import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three/webgpu'
import { type EraId, eraById } from '../data/eras'
import { useStore } from '../store'
import { loadEarth } from './assets'
import { cubeSphere, toVector } from './geo'
import { LabelProjector } from './labels'
import {
  ATMOSPHERE_RADIUS,
  CLOUD_RADIUS,
  createAtmosphere,
  createLayer,
  type Layer,
  SUN_INTENSITY,
  world,
} from './materials'
import { FossilSites, Graticule, Stars } from './overlays'

const cloudSphere = cubeSphere(64)
/** Mountains cast shadows; phones get a coarser map. */
const shadowSize = navigator.maxTouchPoints > 1 ? 2048 : 4096
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

interface Shown {
  era: EraId
  geometry: THREE.BufferGeometry
  layer: Layer
}

/** Shows the selected era; the previous Earth stays underneath until the dissolve is over. */
function Earths() {
  const era = useStore((s) => s.era)
  const [stack, setStack] = useState<Shown[]>([])

  useEffect(() => {
    let stale = false
    loadEarth(era)
      .then((a) => {
        if (stale) return
        setStack((prev) => {
          const last = prev.at(-1)
          if (last?.era === era) return prev
          const next = { era, geometry: a.geometry, layer: createLayer(a) }
          return last ? [last, next] : [next]
        })
        useStore.getState().set({ shown: era })
      })
      .catch((e: unknown) => {
        console.error(e)
        if (!stale) useStore.getState().set({ error: 'Le modèle de cette période n’a pas pu être chargé.' })
      })
    return () => {
      stale = true
    }
  }, [era])

  useFrame((_, dt) => {
    const top = stack.at(-1)
    if (!top) return
    const p = top.layer.progress
    if (p.value < 1) p.value = reducedMotion ? 1 : Math.min(1, p.value + Math.min(dt, 0.05) / 1.6)
    const old = stack.length > 1 ? stack[0] : undefined
    if (old) {
      old.layer.invert.value = 1
      old.layer.progress.value = p.value
      if (p.value >= 1) {
        old.layer.ground.dispose()
        old.layer.cloud.dispose()
        setStack([top])
      }
    }
  })

  return stack.map(({ era, geometry, layer }) => (
    <group key={era}>
      <mesh geometry={geometry} material={layer.ground} frustumCulled={false} castShadow receiveShadow />
      <mesh geometry={cloudSphere} material={layer.cloud} scale={CLOUD_RADIUS} renderOrder={1} />
    </group>
  ))
}

function Atmosphere() {
  const material = useMemo(createAtmosphere, [])
  return (
    <mesh material={material} renderOrder={3}>
      <sphereGeometry args={[ATMOSPHERE_RADIUS, 96, 64]} />
    </mesh>
  )
}

const UP = new THREE.Vector3(0, 1, 0)

/** Camera moves and lighting. The sun trails the camera so the visible face is always lit from the side. */
function Rig() {
  const { camera, controls } = useThree()
  const sun = useRef<THREE.DirectionalLight>(null)
  const target = useRef<THREE.Vector3 | null>(null)
  const era = useStore((s) => s.era)
  const taxon = useStore((s) => s.taxon)
  const portrait = useThree((s) => s.size.width < s.size.height)

  useEffect(() => {
    const { view, data } = eraById(era)
    const sites = taxon ? (data.fossils[taxon]?.sites ?? []) : []
    if (sites.length) {
      // Aim at the site with the most neighbours rather than at a mean that may fall in an ocean.
      const v = sites.map((s) => toVector(s.lon, s.lat))
      const score = v.map((a) => v.reduce((n, b) => n + Math.exp((a.dot(b) - 1) * 12), 0))
      target.current = (v[score.indexOf(Math.max(...score))] as THREE.Vector3).clone()
    } else if (!taxon) target.current = toVector(view.lon, view.lat)
  }, [era, taxon])

  useEffect(() => {
    camera.position.setLength(portrait ? 4.6 : 3.7)
  }, [camera, portrait])

  // On wide screens the timeline covers the bottom; centre the globe in what is left.
  const { width, height } = useThree((s) => s.size)
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return
    if (width >= 1024) camera.setViewOffset(width, height, 0, 62, width, height)
    else camera.clearViewOffset()
  }, [camera, width, height])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      target.current = null
    }
    const c = controls as unknown as THREE.EventDispatcher<{ start: object }>
    c.addEventListener('start', stop)
    return () => c.removeEventListener('start', stop)
  }, [controls])

  const { side, dir, q } = useMemo(
    () => ({ side: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion() }),
    [],
  )
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (target.current) {
      const r = camera.position.length()
      const now = dir.copy(camera.position).normalize()
      const angle = now.angleTo(target.current)
      if (angle < 0.004) target.current = null
      else {
        const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 2.6)
        // Interpolating longitude and latitude keeps north up during the move.
        const a = new THREE.Spherical().setFromVector3(now)
        const b = new THREE.Spherical().setFromVector3(target.current)
        const d = THREE.MathUtils.euclideanModulo(b.theta - a.theta + Math.PI, Math.PI * 2) - Math.PI
        a.theta += d * k
        a.phi = THREE.MathUtils.clamp(a.phi + (b.phi - a.phi) * k, 0.12, Math.PI - 0.12)
        a.radius = r
        camera.position.setFromSpherical(a)
        camera.lookAt(0, 0, 0)
        if (Math.abs(d) < 0.004) target.current = null
      }
    }
    dir.copy(camera.position).normalize()
    side.crossVectors(UP, dir).normalize()
    dir.applyQuaternion(q.setFromAxisAngle(side, -0.3)).applyQuaternion(q.setFromAxisAngle(UP, -0.82))
    world.sun.value.lerp(dir, 1 - Math.exp(-dt * 3)).normalize()
    sun.current?.position.copy(world.sun.value).multiplyScalar(3)

    const s = useStore.getState()
    const ease = 1 - Math.exp(-dt * 5)
    world.seaLevel.value += (s.seaLevel - world.seaLevel.value) * ease
    world.clouds.value += ((s.clouds ? 1 : 0) - world.clouds.value) * ease
  })

  return (
    <>
      <directionalLight
        ref={sun}
        intensity={SUN_INTENSITY}
        color="#fff4e4"
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-1.05}
        shadow-camera-right={1.05}
        shadow-camera-top={1.05}
        shadow-camera-bottom={-1.05}
        shadow-camera-near={1.5}
        shadow-camera-far={3.6}
        shadow-bias={-0.0006}
        shadow-normalBias={0.0025}
      />
      <ambientLight intensity={0.16} color="#9db8dc" />
    </>
  )
}

function Controls() {
  const rotate = useStore((s) => s.rotate && !s.taxon)
  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={0.45}
      zoomSpeed={0.6}
      minDistance={1.55}
      maxDistance={6}
      autoRotate={rotate && !reducedMotion}
      autoRotateSpeed={0.22}
    />
  )
}

export default function Globe() {
  const start = useMemo(() => {
    const { view } = eraById(useStore.getState().era)
    return toVector(view.lon - 35, view.lat, 3.7)
  }, [])
  return (
    <Canvas
      shadows="percentage"
      camera={{ position: start, fov: 38, near: 0.05, far: 200 }}
      dpr={[1, 2]}
      gl={async (props) => {
        const force = new URLSearchParams(location.search).has('webgl')
        const r = new THREE.WebGPURenderer({
          canvas: props.canvas as HTMLCanvasElement,
          antialias: true,
          forceWebGL: force,
        })
        r.toneMapping = THREE.ACESFilmicToneMapping
        r.toneMappingExposure = 1.05
        await r.init()
        return r
      }}
    >
      <color attach="background" args={['#030406']} />
      <Stars />
      <Rig />
      <Earths />
      <Atmosphere />
      <Graticule />
      <FossilSites />
      <LabelProjector />
      <Controls />
    </Canvas>
  )
}
