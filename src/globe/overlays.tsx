import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { eraById } from '../data/eras'
import { useStore } from '../store'
import { toVector } from './geo'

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

function circle(lat: number) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < 180; i++) pts.push(toVector(i * 2, lat, 1.013), toVector(i * 2 + 2, lat, 1.013))
  return pts
}

export function Graticule() {
  const visible = useStore((s) => s.graticule)
  const [grid, equator] = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (const lat of [-60, -30, 30, 60]) pts.push(...circle(lat))
    for (let lon = 0; lon < 360; lon += 30)
      for (let i = -80; i < 80; i += 2) pts.push(toVector(lon, i, 1.013), toVector(lon, i + 2, 1.013))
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

const Z = new THREE.Vector3(0, 0, 1)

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
  const o = useMemo(() => new THREE.Object3D(), [])
  const scale = useRef(0)
  useEffect(() => {
    if (sites.length) scale.current = 0
  }, [sites])

  useFrame(({ camera }, dt) => {
    scale.current = Math.min(1, scale.current + dt * 2.5)
    const zoom = (camera.position.length() - 0.9) / 2.2
    for (const m of [ring.current, dot.current]) {
      if (!m) continue
      sites.forEach((s, i) => {
        toVector(s.lon, s.lat, 1.017, o.position)
        o.quaternion.setFromUnitVectors(Z, o.position.clone().normalize())
        o.scale.setScalar(zoom * scale.current * (0.8 + Math.min(Math.log10(s.n + 1), 1.6) * 0.5))
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      })
      m.count = sites.length
      m.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      <instancedMesh ref={ring} args={[undefined, undefined, 256]} frustumCulled={false} renderOrder={5}>
        <ringGeometry args={[0.0145, 0.0185, 32]} />
        <meshBasicMaterial color="#1a1206" transparent opacity={0.75} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={dot} args={[undefined, undefined, 256]} frustumCulled={false} renderOrder={6}>
        <circleGeometry args={[0.0145, 32]} />
        <meshBasicMaterial color="#ffc24d" transparent opacity={0.92} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  )
}
