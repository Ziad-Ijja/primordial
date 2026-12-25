import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three/webgpu'
import { eraById } from '../data/eras'
import { useStore } from '../store'
import { loadEarth } from './assets'
import { METRE, toVector } from './geo'
import { wake } from './pace'

/** Decorative star field: the real Palaeozoic sky is unknown, so no constellation is implied. */
export function Stars() {
  const mesh = useMemo(() => {
    const count = 2600
    const m = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.05, 5),
      new THREE.MeshBasicNodeMaterial({ depthWrite: false, toneMapped: false }),
      count,
    )
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < count; i++) {
      const z = rnd() * 2 - 1
      const a = rnd() * Math.PI * 2
      const r = Math.sqrt(1 - z * z)
      o.position.set(r * Math.cos(a), z, r * Math.sin(a)).multiplyScalar(90)
      o.lookAt(0, 0, 0)
      const mag = rnd() ** 7
      o.scale.setScalar(0.7 + mag * 1.6)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.setHSL(rnd() > 0.7 ? 0.08 : 0.6, 0.35, 0.16 + mag * 0.7))
    }
    m.frustumCulled = false
    return m
  }, [])
  return <primitive object={mesh} />
}

/** Just above the clouds, hence above all but the highest summits. */
const GRID_RADIUS = 1.027

function circle(lat: number) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < 180; i++)
    pts.push(toVector(i * 2, lat, GRID_RADIUS), toVector(i * 2 + 2, lat, GRID_RADIUS))
  return pts
}

export function Graticule() {
  const visible = useStore((s) => s.graticule)
  const [grid, equator] = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (const lat of [-60, -30, 30, 60]) pts.push(...circle(lat))
    for (let lon = 0; lon < 360; lon += 30)
      for (let i = -80; i < 80; i += 2)
        pts.push(toVector(lon, i, GRID_RADIUS), toVector(lon, i + 2, GRID_RADIUS))
    return [
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.BufferGeometry().setFromPoints(circle(0)),
    ]
  }, [])
  return (
    <group visible={visible}>
      <lineSegments geometry={grid} renderOrder={4}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} />
      </lineSegments>
      <lineSegments geometry={equator} renderOrder={4}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
      </lineSegments>
    </group>
  )
}

/** Today's coastlines, moved with their plates: the easiest way to find a familiar shape on an old Earth. */
export function Coasts() {
  const era = useStore((s) => s.shown)
  const visible = useStore((s) => s.coasts)
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null)
  useEffect(() => {
    if (!era || !visible) return
    let stale = false
    fetch(`${import.meta.env.BASE_URL}earth/${era}/coast.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((buffer) => {
        if (stale) return
        const pts: THREE.Vector3[] = []
        let last: THREE.Vector3 | null = null
        const v = new Int16Array(buffer)
        for (let i = 0; i < v.length; i += 2) {
          const lon = v[i] as number
          const next = lon === 32767 ? null : toVector(lon / 100, (v[i + 1] as number) / 100, GRID_RADIUS)
          if (last && next) pts.push(last, next)
          last = next
        }
        setGeometry(new THREE.BufferGeometry().setFromPoints(pts))
        wake()
      })
      .catch((e: unknown) => console.error(e))
    return () => {
      stale = true
      setGeometry(null)
    }
  }, [era, visible])
  if (!geometry) return null
  return (
    <lineSegments geometry={geometry} renderOrder={4}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.75} depthWrite={false} />
    </lineSegments>
  )
}

const Z = new THREE.Vector3(0, 0, 1)

/** Highest ground within about 100 km of each position, so that no marker sinks into a mountain. */
function groundRadius(geometry: THREE.BufferGeometry, at: THREE.Vector3[]) {
  const p = geometry.getAttribute('position').array
  const h = geometry.getAttribute('height').array
  const top = at.map(() => 0)
  for (let i = 0; i < h.length; i++) {
    const [x, y, z] = [p[i * 3] as number, p[i * 3 + 1] as number, p[i * 3 + 2] as number]
    at.forEach((v, k) => {
      if (x * v.x + y * v.y + z * v.z > 0.99987) top[k] = Math.max(top[k] as number, h[i] as number)
    })
  }
  return top.map((m) => 1 + m * METRE)
}

/** One disc per fossil locality of the selected genus, at its reconstructed position. */
export function FossilSites() {
  const era = useStore((s) => s.era)
  const shown = useStore((s) => s.shown)
  const taxon = useStore((s) => s.taxon)
  const ring = useRef<THREE.InstancedMesh>(null)
  const dot = useRef<THREE.InstancedMesh>(null)
  const sites = useMemo(
    () => (taxon && shown === era ? (eraById(era).data.fossils[taxon]?.sites ?? []) : []),
    [era, shown, taxon],
  )
  const [ground, setGround] = useState<number[]>([])
  useEffect(() => {
    let stale = false
    setGround([])
    if (sites.length)
      loadEarth(era).then(
        (a) =>
          stale ||
          setGround(
            groundRadius(
              a.geometry,
              sites.map((s) => toVector(s.lon, s.lat)),
            ),
          ),
        () => {},
      )
    return () => {
      stale = true
    }
  }, [era, sites])
  const o = useMemo(() => new THREE.Object3D(), [])
  const scale = useRef(0)
  useEffect(() => {
    if (ground.length) scale.current = 0
    wake()
  }, [ground])

  useFrame(({ camera }, dt) => {
    scale.current = Math.min(1, scale.current + dt * 2.5)
    const zoom = (camera.position.length() - 0.9) / 2.2
    for (const m of [ring.current, dot.current]) {
      if (!m) continue
      sites.forEach((s, i) => {
        toVector(s.lon, s.lat, (ground[i] ?? 1) + 0.003, o.position)
        o.quaternion.setFromUnitVectors(Z, o.position.clone().normalize())
        o.scale.setScalar(zoom * scale.current * (0.8 + Math.min(Math.log10(s.n + 1), 1.6) * 0.5))
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      })
      m.count = ground.length === sites.length ? sites.length : 0
      m.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      <instancedMesh ref={ring} args={[undefined, undefined, 256]} frustumCulled={false} renderOrder={5}>
        <ringGeometry args={[0.012, 0.0185, 32]} />
        <meshBasicMaterial color="#000000" transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={dot} args={[undefined, undefined, 256]} frustumCulled={false} renderOrder={6}>
        <circleGeometry args={[0.0125, 32]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  )
}
