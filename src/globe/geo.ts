import * as THREE from 'three/webgpu'
import config from '../../pipeline/eras.json'
import { RELIEF_EXAGGERATION } from './exaggeration'

export const EARTH_RADIUS = 6.371e6
/** Radius change per metre of elevation (globe radius = 1). */
export const METRE = RELIEF_EXAGGERATION / EARTH_RADIUS

/** Geographic to globe coordinates: Y is the north pole, longitude 0 faces +X. */
export function toVector(lon: number, lat: number, radius = 1, out = new THREE.Vector3()) {
  const a = THREE.MathUtils.degToRad(lon)
  const b = THREE.MathUtils.degToRad(lat)
  return out.set(Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)).multiplyScalar(radius)
}

export function toLonLat(v: THREE.Vector3): [lon: number, lat: number] {
  const n = v.clone().normalize()
  return [THREE.MathUtils.radToDeg(Math.atan2(-n.z, n.x)), THREE.MathUtils.radToDeg(Math.asin(n.y))]
}

// Same faces and atlas layout as pipeline/cubesphere.py (which uses Z-up axes).
const FACES = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [0, 1, 0],
    [-1, 0, 0],
    [0, 0, 1],
  ],
  [
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, 1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ],
  [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
] as const

/** Atlas coordinates of a direction: the inverse of `cubeSphere`, with v = 0 on the first row of the image. */
export function atlasUV(v: THREE.Vector3): [u: number, v: number] {
  const [x, y, z] = [v.x, -v.z, v.y] // back to the pipeline's Z-up axes
  const d = [x, y, z, -x, -y, -z]
  const order = [0, 1, 3, 4, 2, 5] // axis faced by each face of FACES
  const f = order.reduce((best, k, i) => ((d[k] ?? 0) > (d[order[best] ?? 0] ?? 0) ? i : best), 0)
  const [N, U, V] = FACES[f] as (typeof FACES)[number]
  const along = (a: readonly number[]) => x * (a[0] ?? 0) + y * (a[1] ?? 0) + z * (a[2] ?? 0)
  const [s, t] = [U, V].map((a) => (Math.atan(along(a) / along(N)) * 2) / Math.PI + 0.5) as [number, number]
  const g = config.atlas.gutter / config.atlas.face
  return [((f % 3) + g + s * (1 - 2 * g)) / 3, 1 - (Math.floor(f / 3) + g + t * (1 - 2 * g)) / 2]
}

/** Smooth sphere carrying the pipeline's atlas UVs. Vertex order matches relief.bin. */
export function cubeSphere(n: number) {
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const g = config.atlas.gutter / config.atlas.face
  FACES.forEach(([N, U, V], f) => {
    const base = pos.length / 3
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const [s, t] = [i / n, j / n]
        const a = Math.tan(((s * 2 - 1) * Math.PI) / 4)
        const b = Math.tan(((t * 2 - 1) * Math.PI) / 4)
        const d = [0, 1, 2].map((k) => (N[k] ?? 0) + a * (U[k] ?? 0) + b * (V[k] ?? 0)) as [
          number,
          number,
          number,
        ]
        const l = Math.hypot(...d)
        pos.push(d[0] / l, d[2] / l, -d[1] / l)
        uv.push(((f % 3) + g + s * (1 - 2 * g)) / 3, 1 - (Math.floor(f / 3) + g + t * (1 - 2 * g)) / 2)
        if (i < n && j < n) {
          const p = base + j * (n + 1) + i
          index.push(p, p + 1, p + n + 2, p, p + n + 2, p + n + 1)
        }
      }
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  return geo
}
