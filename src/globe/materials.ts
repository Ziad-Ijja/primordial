import {
  bumpMap,
  cameraPosition,
  dot,
  exp,
  Fn,
  float,
  fwidth,
  Loop,
  max,
  min,
  mix,
  mx_noise_float,
  normalize,
  normalMap,
  positionGeometry,
  positionWorld,
  smoothstep,
  sqrt,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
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

function earthMaterials(a: EarthAssets, mask: ReturnType<typeof dissolve>) {
  const ground = new THREE.MeshStandardNodeMaterial()
  const up = normalize(positionGeometry)
  const level = world.seaLevel

  // The mesh carries the sea floor; vertices below sea level are lifted to the water surface.
  const radius = max(positionGeometry.length(), level.mul(METRE).add(1))
  ground.positionNode = up.mul(radius)

  const code = texture(a.height).r.mul(2).sub(1) // sign * sqrt(|h| / 6000)
  const h = code.mul(code.abs()).mul(6000)
  const aa = max(fwidth(h).mul(0.75), 1)
  const wet = smoothstep(aa.negate(), aa, level.sub(h))
  const depth = max(level.sub(h), 0)

  const base = texture(a.albedo).rgb
  const nearPresent = smoothstep(-400, -20, level)
  const ice = texture(a.ice).r
  const frozenSea = ice.mul(wet).mul(nearPresent)
  // Sea ice is baked into the colour; once the sea is gone, show plain sediment instead.
  const sediment = mix(vec3(0.39, 0.32, 0.2), vec3(0.075, 0.08, 0.085), smoothstep(100, 3200, h.negate()))
  const bare = mix(base, sediment, ice.mul(smoothstep(0, 60, h.negate())).mul(nearPresent.oneMinus()))

  // Beer-Lambert absorption over the sea floor plus in-water scattering.
  const through = exp(vec3(0.052, 0.0135, 0.0095).mul(depth).negate())
  const scatter = mix(vec3(0.012, 0.115, 0.15), vec3(0.0035, 0.021, 0.058), smoothstep(20, 1800, depth))
  const water = bare.mul(through).mul(0.75).add(scatter.mul(through.oneMinus()))

  const open = wet.mul(frozenSea.oneMinus())
  const cloudShade = texture(a.clouds).bias(float(2.5)).r.mul(world.clouds).mul(0.45).oneMinus()
  ground.colorNode = mix(bare, water, open).mul(cloudShade)
  ground.roughnessNode = mix(mix(float(0.94), float(0.62), ice), float(0.36), open)
  ground.metalness = 0
  ground.normalNode = normalize(mix(normalMap(texture(a.normal), vec2(1.7)), transformNormalToView(up), wet))
  ground.maskNode = mask

  const cloud = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1 })
  const c = texture(a.clouds).r
  cloud.colorNode = vec3(0.92, 0.94, 0.96)
  cloud.opacityNode = smoothstep(0.03, 0.85, c).mul(0.96).mul(world.clouds)
  cloud.normalNode = bumpMap(texture(a.clouds), float(0.35))
  cloud.maskNode = mask
  return { ground, cloud }
}

export const ATMOSPHERE_RADIUS = 1.055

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
  const H = 0.0105
  const rayleigh = vec3(0.046, 0.108, 0.265).div(H)
  const mie = float(0.03 / H)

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
      const tau = rayleigh.add(mie).mul(density.mul(H).mul(min(airmass, 38)).add(depth))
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
      .mul(SUN_INTENSITY * 0.55)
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
