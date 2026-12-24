import * as THREE from 'three/webgpu'
import config from '../../pipeline/eras.json'
import type { EraId } from '../data/eras'
import { cubeSphere } from './geo'

export interface EarthAssets {
  geometry: THREE.BufferGeometry
  albedo: THREE.Texture
  slope: THREE.Texture
  height: THREE.Texture
  ice: THREE.Texture
  clouds: THREE.Texture
}

const cache = new Map<EraId, Promise<EarthAssets>>()
const images = new THREE.TextureLoader()

async function texture(url: string, color = false) {
  const t = await images.loadAsync(url)
  t.flipY = false
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  return t
}

const sphere = cubeSphere(config.meshSubdivisions)

/** The shared sphere plus a `height` attribute, in metres; the shader raises the relief from it. */
async function geometry(url: string) {
  const res = await fetch(url)
  const heights = Float32Array.from(new Int16Array(await res.arrayBuffer()))
  if (!res.ok || heights.length !== sphere.getAttribute('position').count)
    throw new Error(`${url} does not match the globe mesh: run npm run earth`)
  const geo = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv']) geo.setAttribute(name, sphere.getAttribute(name))
  geo.setAttribute('height', new THREE.BufferAttribute(heights, 1))
  geo.setIndex(sphere.getIndex())
  return geo
}

export function loadEarth(era: EraId): Promise<EarthAssets> {
  const hit = cache.get(era)
  if (hit) return hit
  const dir = `${import.meta.env.BASE_URL}earth/${era}`
  const job = Promise.all([
    geometry(`${dir}/relief.bin`),
    texture(`${dir}/albedo.webp`, true),
    texture(`${dir}/slope.webp`),
    texture(`${dir}/height.webp`),
    texture(`${dir}/ice.webp`),
    texture(`${dir}/clouds.webp`),
  ]).then(([geometry, albedo, slope, height, ice, clouds]) => ({
    geometry,
    albedo,
    slope,
    height,
    ice,
    clouds,
  }))
  cache.set(era, job)
  job.catch(() => cache.delete(era))
  return job
}
