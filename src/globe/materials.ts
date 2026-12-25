import {
  abs,
  atan,
  attribute,
  cameraPosition,
  dFdx,
  dFdy,
  dot,
  exp,
  Fn,
  float,
  floor,
  fract,
  fwidth,
  If,
  Loop,
  length,
  log2,
  max,
  min,
  mix,
  mx_noise_float,
  normalize,
  positionGeometry,
  positionWorld,
  sign,
  smoothstep,
  sqrt,
  texture,
  transformNormalToView,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import config from '../../pipeline/eras.json'
import { type EarthAssets, ID_STEP, REACH_KM } from './assets'
import { RELIEF_EXAGGERATION } from './exaggeration'
import { EARTH_RADIUS, METRE } from './geo'

/** Values shared by every layer of the scene, animated from React. */
export const world = {
  sun: uniform(new THREE.Vector3(1, 0.4, 0.5).normalize()),
  seaLevel: uniform(0),
  clouds: uniform(1),
  /** Continents to outline: position in the list plus one, and how visible the highlight is. */
  hovered: uniform(0),
  hoverOn: uniform(0),
  selected: uniform(0),
  selectOn: uniform(0),
}
export const SUN_INTENSITY = 6

/** Worked out only where `on` is true. Noise is what costs most here, and it rarely shows everywhere. */
const only = (on: THREE.Node<'bool'>, rest: number, value: (p: THREE.Node<'vec3'>) => THREE.Node<'float'>) =>
  Fn(() => {
    // Read before the branch: a value first met inside it would not exist outside.
    const p = normalize(positionGeometry).toVar()
    const v = float(rest).toVar()
    If(on, () => {
      v.assign(value(p))
    })
    return v
  })()

/** 0 = fully hidden, 1 = fully visible; `invert` lets the outgoing globe use the same front. */
function dissolve(progress: THREE.UniformNode<'float', number>, invert: THREE.UniformNode<'float', number>) {
  // -1: visible for good once the dissolve is over.
  const n = only(progress.lessThan(1), -1, (p) => mx_noise_float(p.mul(3.2)).mul(0.42).add(0.5))
  const visible = n.lessThan(progress.mul(1.3).sub(0.15))
  return invert.greaterThan(0.5).select(visible.not(), visible)
}

export function createLayer(a: EarthAssets) {
  const progress = uniform(0)
  const invert = uniform(0)
  const mask = dissolve(progress, invert)
  return { ...earthMaterials(a, mask), highlight: highlightMaterial(a, mask), progress, invert }
}
export type Layer = ReturnType<typeof createLayer>

/** Clouds float above all but the highest summits of the exaggerated relief. */
export const CLOUD_RADIUS = 1.025

const G = config.atlas.gutter / config.atlas.face

/**
 * Atlas coordinates of any direction: the shader counterpart of `cubeSphere` in geo.ts.
 * They jump between faces, so textures read this way need an explicit mip level.
 */
const atlasUV = Fn(([dir]: [THREE.Node<'vec3'>]) => {
  const d = vec3(dir.x, dir.z.negate(), dir.y) // back to the pipeline's Z-up axes
  const a = abs(d)
  const st = vec3(0).toVar() // u, v, face
  If(a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z)), () => {
    st.assign(vec3(d.y.div(d.x), d.z.div(a.x), d.x.greaterThan(0).select(float(0), float(2))))
  })
    .ElseIf(a.y.greaterThanEqual(a.z), () => {
      st.assign(vec3(d.x.div(d.y).negate(), d.z.div(a.y), d.y.greaterThan(0).select(float(1), float(3))))
    })
    .Else(() => {
      st.assign(vec3(d.y.div(a.z), d.x.div(d.z).negate(), d.z.greaterThan(0).select(float(4), float(5))))
    })
  const s = atan(st.x)
    .mul(2 / Math.PI)
    .add(0.5)
  const t = atan(st.y)
    .mul(2 / Math.PI)
    .add(0.5)
  const row = floor(st.z.div(3).add(0.01))
  const col = st.z.sub(row.mul(3))
  const k = 1 - 2 * G
  return vec2(col.add(G).add(s.mul(k)).div(3), row.add(G).add(t.mul(k)).div(2).oneMinus())
})

/** Mip level at which one texel covers one pixel; continuous across the atlas seams. */
function mipLevel(map: THREE.Texture, surface: THREE.Node<'vec3'>) {
  const width = (map.image as { width: number }).width
  const pixel = max(length(dFdx(surface)), length(dFdy(surface)))
  return max(log2(pixel.mul(width / 3 / (Math.PI / 2))), 0)
}

function earthMaterials(a: EarthAssets, mask: ReturnType<typeof dissolve>) {
  const ground = new THREE.MeshPhysicalNodeMaterial()
  const up = normalize(positionGeometry)
  const level = world.seaLevel

  // Vertices carry the sea floor; those below sea level are lifted to the water surface.
  ground.positionNode = up.mul(max(attribute<'float'>('height', 'float'), level).mul(METRE).add(1))

  // Logarithmic code, see encode_height in pipeline/maps.py. It saturates at 45 m above sea level.
  const code = texture(a.height)
    .r.mul(255 / 225)
    .sub(1)
  const h = exp(code.abs().mul(Math.log(131)))
    .sub(1)
    .mul(50)
    .mul(sign(code))
  const aa = max(fwidth(h).mul(0.75), 1)
  const wet = smoothstep(aa.negate(), aa, level.sub(h))
  const depth = max(level.sub(h), 0)

  // Grain finer than the texture, only seen from close by.
  const pixel = max(length(dFdx(up)), length(dFdy(up)))
  const close = smoothstep(0.0009, 0.0004, pixel)
  const grain = only(close.greaterThan(0), 0, (p) =>
    mx_noise_float(p.mul(900))
      .mul(0.6)
      .add(mx_noise_float(p.mul(2100)).mul(0.4)),
  )
  const base = texture(a.albedo).rgb.mul(grain.mul(close).mul(0.3).add(1))
  const nearPresent = smoothstep(-400, -20, level)
  const ice = texture(a.ice).r
  const frozenSea = ice.mul(wet).mul(nearPresent)
  // Sea ice is baked into the colour; once the sea is gone, show plain sediment instead.
  const sediment = mix(vec3(0.39, 0.32, 0.2), vec3(0.075, 0.08, 0.085), smoothstep(100, 3200, h.negate()))
  const bare = mix(base, sediment, ice.mul(smoothstep(0, 60, h.negate())).mul(nearPresent.oneMinus()))

  // Beer-Lambert absorption over the sea floor plus in-water scattering. Only the first tens of metres
  // look turquoise; currents and plankton make the open sea slightly uneven.
  const sea = wet.greaterThan(0)
  const patches = only(sea, 0, (p) => mx_noise_float(p.mul(5).add(mx_noise_float(p.mul(9)).mul(0.5)))).toVar()
  const murk = only(sea, 1, (p) => mx_noise_float(p.mul(26).add(patches)).mul(0.5).add(1))
  const through = exp(vec3(0.075, 0.026, 0.02).mul(depth.mul(murk)).negate())
  const shallow = mix(vec3(0.012, 0.085, 0.105), vec3(0.006, 0.036, 0.072), smoothstep(5, 90, depth))
  const deep = mix(vec3(0.0025, 0.0125, 0.036), vec3(0.004, 0.0195, 0.047), patches.mul(0.5).add(0.5))
  const scatter = mix(shallow, deep, smoothstep(40, 700, depth))
  const water = bare.mul(through).mul(0.6).add(scatter.mul(through.oneMinus()))

  const open = wet.mul(frozenSea.oneMinus())
  // Shadow of the clouds, cast along the sun's rays onto the ground below.
  const slant = max(dot(up, world.sun), 0.18)
  const toSun = world.sun.sub(up.mul(dot(up, world.sun))).div(slant)
  const above = normalize(up.add(toSun.mul(CLOUD_RADIUS - 1.004)))
  const cloudShade = texture(a.clouds, atlasUV(above))
    .level(mipLevel(a.clouds, up).add(1.5))
    .r.mul(world.clouds)
    .mul(0.72)
    .oneMinus()
  ground.colorNode = mix(bare, water, open).mul(cloudShade)
  // The sun only leaves a faint sheen on the sea: a brighter one looks like a white stain, since the
  // light follows the camera.
  ground.roughnessNode = mix(mix(float(0.96), float(0.6), ice), float(0.42), open)
  ground.specularIntensityNode = mix(float(0.12), float(0.07), open)
  ground.metalness = 0
  // Slope of the ground as a vector along the surface, see encode_slope in pipeline/surface.py.
  const g = texture(a.slope).rgb.sub(0.5).mul(2)
  const slope = g.div(max(length(g).oneMinus(), 0.02)).mul(0.02 * RELIEF_EXAGGERATION)
  ground.normalNode = transformNormalToView(normalize(up.sub(slope.mul(wet.oneMinus()))))
  ground.maskNode = mask

  const cloud = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1 })
  // Close by, finer billows eat into the thin parts of the texture.
  const smooth = texture(a.clouds).r
  const near = smoothstep(0.0016, 0.0005, max(length(dFdx(up)), length(dFdy(up))))
  const billow = only(near.greaterThan(0), 0, (p) =>
    mx_noise_float(p.mul(420))
      .add(mx_noise_float(p.mul(980)).mul(0.6))
      .add(mx_noise_float(p.mul(2300)).mul(0.15)),
  )
  const c = smooth.add(billow.mul(smooth).mul(smooth.oneMinus().add(0.12)).mul(0.95).mul(near)).clamp(0, 1)
  // Light reaching a point of the layer depends on how much cloud stands between it and the sun.
  const lod = mipLevel(a.clouds, up)
  const tilt = world.sun.sub(up.mul(dot(up, world.sun)))
  const towards = (step: number, blur: number) =>
    texture(a.clouds, atlasUV(normalize(up.add(tilt.mul(step))))).level(lod.add(blur)).r
  const relief = c.sub(towards(0.0035, 0.5).mul(0.5).add(towards(0.011, 2).mul(0.5)))
  const thick = smoothstep(0.15, 0.95, c)
  const lit = relief
    .mul(0.85)
    .add(mix(float(0.86), float(0.94), thick))
    .clamp(0.42, 1)
  cloud.colorNode = mix(vec3(0.62, 0.7, 0.82), vec3(1, 0.99, 0.97), lit).mul(lit)
  cloud.opacityNode = c.pow(1.15).mul(1.04).clamp(0, 0.98).mul(world.clouds)
  cloud.normalNode = transformNormalToView(up)
  cloud.maskNode = mask
  return { ground, cloud }
}

/**
 * Drawn after the clouds, on the ground: outline of the continent pointed at or selected, everything
 * outside the selected one darkened, and its flooded shelf tinted.
 */
function highlightMaterial(a: EarthAssets, mask: ReturnType<typeof dissolve>) {
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const up = normalize(positionGeometry)
  m.positionNode = up.mul(max(attribute<'float'>('height', 'float'), world.seaLevel).mul(METRE).add(1.0005))
  const at = uv()
  const { width, height } = a.regions.id.image as { width: number; height: number }
  const idAt = (x: number, y: number) =>
    texture(a.regions.id, at.add(vec2(x / width, y / height)))
      .r.mul(255 / ID_STEP)
      .round()
  const around = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
    idAt(3 * Math.cos((k * Math.PI) / 4), 3 * Math.sin((k * Math.PI) / 4)),
  )
  // The four texels around the point, blended by hand: the number of a continent cannot be interpolated, the
  // distance to its edge can.
  const toKm = (v: THREE.Node<'float'>) =>
    v
      .mul(255)
      .sub(128)
      .mul(REACH_KM / 127)
  const cell = at.mul(vec2(width, height)).sub(0.5)
  const f = fract(cell)
  const corners = [0, 1, 2, 3].map((k) => {
    const [x, y] = [k % 2, k >> 1]
    const texel = floor(cell)
      .add(vec2(x + 0.5, y + 0.5))
      .div(vec2(width, height))
    const weight = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus())
    const t = texture(a.regions.id, texel)
    return { id: t.r.mul(255 / ID_STEP).round(), km: toKm(t.b), weight }
  })
  const km = toKm(texture(a.regions.outline, at).g)
  const pixel = max(length(dFdx(up)), length(dFdy(up))).mul(EARTH_RADIUS / 1000)
  const width1 = max(pixel.mul(1.5), 5)
  const layer = (id: THREE.UniformNode<'float', number>, on: THREE.UniformNode<'float', number>) => {
    const is = (n: THREE.Node<'float'>) => abs(n.sub(id)).lessThan(0.5).select(float(1), float(0))
    // Distance inside the continent, negative outside it, whether in the deep sea or on a neighbour.
    const depth = corners.reduce<THREE.Node<'float'>>(
      (v, c) => v.add(mix(abs(c.km).negate(), c.km, is(c.id)).mul(c.weight)),
      float(0),
    )
    // From zero up only: at the edges of the other continents this distance comes close to zero from below.
    const inside = smoothstep(0, pixel.mul(2), depth).mul(on)
    // A few texels of tolerance keep the line whole on the coast, but it must not run on along the neighbour's.
    const beyond = corners.reduce<THREE.Node<'float'>>(
      (v, c) => v.add(is(c.id).oneMinus().mul(max(c.km, 0)).mul(c.weight)),
      float(0),
    )
    const near = around
      .reduce<THREE.Node<'float'>>((v, n) => max(v, is(n)), float(0))
      .mul(smoothstep(width1.mul(2), width1, beyond))
      .mul(on)
    // The coast, and on land the border with a neighbour.
    const away = min(abs(km), km.greaterThan(0).select(abs(depth), float(REACH_KM)))
    const line = smoothstep(width1.add(pixel), width1, away).mul(near)
    const halo = smoothstep(width1.mul(3.2), width1, away).mul(near)
    return { inside, line, halo, on }
  }
  const h = layer(world.hovered, world.hoverOn)
  const s = layer(world.selected, world.selectOn)
  // At the rim of the globe a pixel covers so much ground that the line would smear.
  const bright = max(h.line, s.line).mul(smoothstep(160, 70, pixel))
  const flooded = smoothstep(4, -4, km)
  const fill = max(h.inside.mul(s.inside.oneMinus()).mul(0.1), max(h.inside, s.inside).mul(flooded).mul(0.26))
  const dark = max(max(h.halo, s.halo).mul(0.45), s.on.sub(s.inside).max(0).mul(h.inside.oneMinus()).mul(0.5))
  const tint = bright.add(bright.oneMinus().mul(fill))
  const alpha = tint.add(tint.oneMinus().mul(dark))
  // Ochre: has to stand out on ice, forest and desert alike.
  m.colorNode = vec3(0.95, 0.56, 0.12).mul(tint.div(max(alpha, 0.001)))
  m.opacityNode = alpha
  m.maskNode = mask
  return m
}

export const ATMOSPHERE_RADIUS = 1.06

/**
 * Single scattering, ray-marched. Optical depths are the real clear-sky values for the
 * modern N2/O2 mix; the shell is thicker than reality to match the exaggerated relief.
 * Its colour is the same in every era on purpose: Rayleigh scattering barely depends on
 * the O2 or CO2 changes at stake.
 */
export function createAtmosphere() {
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  })
  const STEPS = 14
  const H = 0.0072
  const rayleigh = vec3(0.046, 0.108, 0.265).div(H)
  const mie = float(0.014 / H)

  m.fragmentNode = Fn(() => {
    const ro = cameraPosition
    const rd = normalize(positionWorld.sub(ro))
    const b = dot(ro, rd)
    const c = dot(ro, ro)
    const outer = max(
      b
        .mul(b)
        .sub(c)
        .add(ATMOSPHERE_RADIUS ** 2),
      0,
    )
    const near = b.negate().sub(sqrt(outer))
    const inner = b.mul(b).sub(c).add(1)
    const far = inner.greaterThan(0).select(b.negate().sub(sqrt(max(inner, 0))), b.negate().add(sqrt(outer)))
    const dt = max(far.sub(near), 0).div(STEPS)

    const depth = float(0).toVar()
    const light = vec3(0).toVar()
    const glare = vec3(0).toVar()
    Loop(STEPS, ({ i }) => {
      const p = ro.add(rd.mul(near.add(dt.mul(float(i).add(0.5)))))
      const r = p.length()
      const density = exp(max(r.sub(1), 0).div(-H))
      const slab = density.mul(dt)
      depth.addAssign(slab.mul(0.5))
      const mu = dot(p, world.sun).div(r)
      // Sun path length approximated by a softened secant; the planet's shadow by a ramp.
      const airmass = float(1).div(
        max(mu, 0)
          .add(exp(max(mu, -0.2).mul(-9)).mul(0.055))
          .add(0.012),
      )
      const lit = smoothstep(-0.19, 0.04, mu)
      const tau = rayleigh.add(mie).mul(density.mul(H).mul(min(airmass, 9)).add(depth.mul(0.5)))
      const s = exp(tau.negate()).mul(slab).mul(lit)
      light.addAssign(s)
      glare.addAssign(s)
      depth.addAssign(slab.mul(0.5))
    })
    const cos = dot(rd, world.sun)
    const phaseR = cos.mul(cos).add(1).mul(0.0597)
    const g = 0.74
    const phaseM = float((1 - g * g) / (4 * Math.PI)).div(
      float(1 + g * g)
        .sub(cos.mul(2 * g))
        .pow(1.5),
    )
    const rgb = light
      .mul(rayleigh)
      .mul(phaseR)
      .add(glare.mul(mie).mul(phaseM))
      .mul(SUN_INTENSITY * 0.42)
    const veil = exp(rayleigh.add(mie).mul(depth).negate())
    return vec4(
      rgb,
      dot(veil, vec3(1 / 3))
        .oneMinus()
        .clamp(0, 1),
    )
  })()
  return m
}
