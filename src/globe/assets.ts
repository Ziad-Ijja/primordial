import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three/webgpu'
import type { EraId } from '../data/eras'

export interface EarthAssets {
  geometry: THREE.BufferGeometry
  albedo: THREE.Texture
  normal: THREE.Texture
  height: THREE.Texture
  ice: THREE.Texture
  clouds: THREE.Texture
}

const cache = new Map<EraId, Promise<EarthAssets>>()
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const images = new THREE.TextureLoader()

/** Small or low-density screens cannot resolve the 6K set, so they get the half-size one. */
const half = () =>
  Math.max(screen.width, screen.height) * devicePixelRatio < 1600 || navigator.maxTouchPoints > 1

async function texture(url: string, color = false) {
  const t = await images.loadAsync(url)
  t.flipY = false
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  return t
}

async function geometry(url: string) {
  const { scene } = await gltf.loadAsync(url)
  scene.updateMatrixWorld(true)
  let mesh: THREE.Mesh | undefined
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) mesh = o
  })
  if (!mesh) throw new Error(`${url} contains no mesh`)
  // Positions are quantised in the file; restore real globe units so that the shader
  // can read elevation as |position| - 1.
  const src = mesh.geometry.getAttribute('position')
  const out = new Float32Array(src.count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < src.count; i++)
    v.fromBufferAttribute(src, i)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(out, i * 3)
  mesh.geometry.setAttribute('position', new THREE.BufferAttribute(out, 3))
  return mesh.geometry as THREE.BufferGeometry
}

export function loadEarth(era: EraId): Promise<EarthAssets> {
  const hit = cache.get(era)
  if (hit) return hit
  const dir = `${import.meta.env.BASE_URL}earth/${era}`
  const s = half() ? '-half' : ''
  const job = Promise.all([
    geometry(`${dir}/earth.glb`),
    texture(`${dir}/albedo${s}.webp`, true),
    texture(`${dir}/normal${s}.webp`),
    texture(`${dir}/height${s}.webp`),
    texture(`${dir}/ice.webp`),
    texture(`${dir}/clouds${s}.webp`),
  ]).then(([geometry, albedo, normal, height, ice, clouds]) => ({
    geometry,
    albedo,
    normal,
    height,
    ice,
    clouds,
  }))
  cache.set(era, job)
  job.catch(() => cache.delete(era))
  return job
}
