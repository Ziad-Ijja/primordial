import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { atlasUV, cubeSphere, toLonLat, toVector } from '../globe/geo'

it('round-trips longitude and latitude', () => {
  for (const [lon, lat] of [
    [0, 0],
    [90, 0],
    [-120, 38],
    [156.5, -28.5],
    [-10.8, -86.5],
  ] as const) {
    const [a, b] = toLonLat(toVector(lon, lat, 2.5))
    expect(a).toBeCloseTo(lon, 6)
    expect(b).toBeCloseTo(lat, 6)
  }
})

it('puts north on +Y and 90E on -Z', () => {
  expect(toVector(0, 90).y).toBeCloseTo(1)
  expect(toVector(90, 0).z).toBeCloseTo(-1)
})

it('builds an outward-facing unit sphere with UVs inside the atlas', () => {
  const geo = cubeSphere(4)
  const p = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    expect(Math.hypot(p.getX(i), p.getY(i), p.getZ(i))).toBeCloseTo(1, 5)
    expect(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1).toBe(true)
  }
  const idx = geo.getIndex()
  if (!idx) throw new Error('no index')
  const at = (k: number) => [p.getX(idx.getX(k)), p.getY(idx.getX(k)), p.getZ(idx.getX(k))] as const
  for (let k = 0; k < idx.count; k += 3) {
    const [a, b, c] = [at(k), at(k + 1), at(k + 2)]
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const
    expect(n[0] * a[0] + n[1] * a[1] + n[2] * a[2]).toBeGreaterThan(0)
  }
})

it('finds the atlas coordinates of any direction', () => {
  const geo = cubeSphere(7) // odd, so that no vertex sits on a face centre line by symmetry
  const p = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  const n = 8
  for (let i = 0; i < p.count; i++) {
    const [row, col] = [Math.floor((i % (n * n)) / n), i % n]
    if (row % 7 === 0 || col % 7 === 0) continue // edges belong to two faces
    const [u, v] = atlasUV(new THREE.Vector3().fromBufferAttribute(p, i))
    expect(u).toBeCloseTo(uv.getX(i), 5)
    expect(v).toBeCloseTo(uv.getY(i), 5)
  }
})
