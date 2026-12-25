import * as THREE from 'three/webgpu'
import config from '../../pipeline/eras.json'
import type { EraId } from '../data/eras'
import { atlasUV, cubeSphere } from './geo'

export interface EarthAssets {
  geometry: THREE.BufferGeometry
  albedo: THREE.Texture
  slope: THREE.Texture
  height: THREE.Texture
  ice: THREE.Texture
  clouds: THREE.Texture
  regions: RegionMap
}

/** Which continent each point belongs to, written by pipeline/regions.py. */
export interface RegionMap {
  /** Red = continent; same image, unfiltered. */
  id: THREE.Texture
  /** Green = distance to the outline, blue = distance to the continent's own edge at sea, both filtered. */
  outline: THREE.Texture
  /** Position in the era's list of continents, or -1 in the open sea. */
  at: (dir: THREE.Vector3) => number
}
/** Red step between continents, and distance at which green saturates: ID_STEP and REACH_KM in the pipeline. */
export const ID_STEP = 20
export const REACH_KM = 160
/** Small islands stay easy to point at: the sea counts as theirs up to this distance. */
const SNAP_KM = 60

const cache = new Map<EraId, Promise<EarthAssets>>()
const images = new THREE.TextureLoader()

async function texture(url: string, color = false) {
  const t = await images.loadAsync(url)
  t.flipY = false
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  return t
}

async function regionMap(url: string): Promise<RegionMap> {
  const outline = await texture(url)
  outline.generateMipmaps = false
  outline.minFilter = THREE.LinearFilter
  const id = outline.clone()
  id.minFilter = id.magFilter = THREE.NearestFilter
  id.anisotropy = 1
  const image = outline.image as HTMLImageElement
  const canvas = new OffscreenCanvas(image.width, image.height)
  const context = canvas.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D
  context.drawImage(image, 0, 0)
  const { data, width, height } = context.getImageData(0, 0, image.width, image.height)
  const at = (dir: THREE.Vector3) => {
    const [u, v] = atlasUV(dir)
    const i = (Math.floor(v * height) * width + Math.floor(u * width)) * 4
    const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3)
    return b > 127 || g > 128 - (SNAP_KM / REACH_KM) * 127 ? Math.round(r / ID_STEP) - 1 : -1
  }
  return { id, outline, at }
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
    regionMap(`${dir}/regions.webp`),
  ]).then(([geometry, albedo, slope, height, ice, clouds, regions]) => ({
    geometry,
    albedo,
    slope,
    height,
    ice,
    clouds,
    regions,
  }))
  cache.set(era, job)
  job.catch(() => cache.delete(era))
  return job
}
