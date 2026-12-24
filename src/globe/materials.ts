import {
  abs,
  atan,
  cameraPosition,
  dFdx,
  dFdy,
  dot,
  exp,
  Fn,
  float,
  floor,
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
  normalLocal,
  normalMap,
  positionGeometry,
  positionWorld,
  sign,
  smoothstep,
  sqrt,
  texture,
  transformNormalToView,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import config from '../../pipeline/eras.json'
import type { EarthAssets } from './assets'
import { METRE } from './geo'

/** Values shared by every layer of the scene, animated from React. */
export const world = {
  sun: uniform(new THREE.Vector3(1, 0.4, 0.5).normalize()),
  seaLevel: uniform(0),
  clouds: uniform(1),
}
export const SUN_INTENSITY = 6

/** 0 = fully hidden, 1 = fully visible; `invert` lets the outgoing globe use the same front. */
function dissolve(progress: THREE.UniformNode<'float', number>, invert: THREE.UniformNode<'float', number>) {
  const n = mx_noise_float(normalize(positionGeometry).mul(3.2)).mul(0.42).add(0.5)
  const visible = n.lessThan(progress.mul(1.3).sub(0.15))
  return invert.greaterThan(0.5).select(visible.not(), visible)
}

export function createLayer(a: EarthAssets) {
  const progress = uniform(0)
  const invert = uniform(0)
  const mask = dissolve(progress, invert)
  return { ...earthMaterials(a, mask), progress, invert }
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
  // Normalised per vertex first: otherwise the relief of the sea floor would wrinkle the water above it.
  const up = normalize(varying(normalize(positionGeometry)))
  const level = world.seaLevel

  // The mesh carries the sea floor; vertices below sea level are lifted to the water surface.
  // They take the normal of the water too: three.js derives extra roughness from it, which would
  // print the slopes of the sea floor on the reflection of the sun.
  ground.positionNode = Fn(() => {
    const out = normalize(positionGeometry)
    const surface = level.mul(METRE).add(1)
    const height = positionGeometry.length()
    normalLocal.assign(height.lessThan(surface).select(out, normalLocal))
    return out.mul(max(height, surface))
  })()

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
  const grain = mx_noise_float(up.mul(900))
    .mul(0.6)
    .add(mx_noise_float(up.mul(2100)).mul(0.4))
  const base = texture(a.albedo).rgb.mul(grain.mul(close).mul(0.3).add(1))
  const nearPresent = smoothstep(-400, -20, level)
  const ice = texture(a.ice).r
  const frozenSea = ice.mul(wet).mul(nearPresent)
  // Sea ice is baked into the colour; once the sea is gone, show plain sediment instead.
  const sediment = mix(vec3(0.39, 0.32, 0.2), vec3(0.075, 0.08, 0.085), smoothstep(100, 3200, h.negate()))
  const bare = mix(base, sediment, ice.mul(smoothstep(0, 60, h.negate())).mul(nearPresent.oneMinus()))

  // Beer-Lambert absorption over the sea floor plus in-water scattering. Only the first tens of metres
  // look turquoise; currents and plankton make the open sea slightly uneven.
  const patches = mx_noise_float(up.mul(5).add(mx_noise_float(up.mul(9)).mul(0.5)))
  const murk = mx_noise_float(up.mul(26).add(patches)).mul(0.5).add(1)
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
  // Wind roughens the sea unevenly, which breaks up the reflection of the sun.
  const wind = mx_noise_float(up.mul(vec3(7, 15, 7)))
    .mul(0.05)
    .add(0.4)
  ground.roughnessNode = mix(mix(float(0.96), float(0.6), ice), wind, open)
  ground.specularIntensityNode = mix(float(0.12), float(0.42), open)
  ground.metalness = 0
  ground.normalNode = normalize(mix(normalMap(texture(a.normal), vec2(1.25)), transformNormalToView(up), wet))
  ground.maskNode = mask

  const cloud = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1 })
  // Close by, finer billows eat into the thin parts of the texture.
  const smooth = texture(a.clouds).r
  const near = smoothstep(0.0016, 0.0005, max(length(dFdx(up)), length(dFdy(up))))
  const billow = mx_noise_float(up.mul(420))
    .add(mx_noise_float(up.mul(980)).mul(0.6))
    .add(mx_noise_float(up.mul(2300)).mul(0.15))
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
      const tau = rayleigh.add(mie).mul(density.mul(H).mul(min(airmass, 38)).add(depth.mul(0.5)))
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
