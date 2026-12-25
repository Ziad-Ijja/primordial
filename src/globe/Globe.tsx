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
import { Coasts, FossilSites, Graticule, Stars } from './overlays'
import { Pace, reducedMotion, resolution, turning, wake } from './pace'
import { Pointer } from './pointer'

const cloudSphere = cubeSphere(64)
/** Mountains cast shadows; phones get a coarser map. */
const shadowSize = navigator.maxTouchPoints > 1 ? 2048 : 4096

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

  const highlight = useRef<THREE.Mesh>(null)
  const clouds = useRef<(THREE.Mesh | null)[]>([])
  useFrame((_, dt) => {
    const top = stack.at(-1)
    if (!top) return
    if (highlight.current) highlight.current.visible = world.hoverOn.value + world.selectOn.value > 0.01
    for (const m of clouds.current) if (m) m.visible = world.clouds.value > 0.005
    const p = top.layer.progress
    if (p.value < 1) {
      wake()
      p.value = reducedMotion ? 1 : Math.min(1, p.value + Math.min(dt, 0.05) / 1.6)
    }
    const old = stack.length > 1 ? stack[0] : undefined
    if (old) {
      old.layer.invert.value = 1
      old.layer.progress.value = p.value
      if (p.value >= 1) {
        old.layer.ground.dispose()
        old.layer.cloud.dispose()
        old.layer.highlight.dispose()
        setStack([top])
      }
    }
  })

  return stack.map(({ era, geometry, layer }, i) => (
    <group key={era}>
      <mesh geometry={geometry} material={layer.ground} frustumCulled={false} castShadow receiveShadow />
      <mesh
        ref={(m) => {
          clouds.current[i] = m
        }}
        geometry={cloudSphere}
        material={layer.cloud}
        scale={CLOUD_RADIUS}
        renderOrder={1}
      />
      {i === stack.length - 1 && (
        <mesh
          ref={highlight}
          geometry={geometry}
          material={layer.highlight}
          frustumCulled={false}
          renderOrder={2}
          visible={false}
        />
      )}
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

/** Space taken by the interface on wide screens, in pixels; same values as in index.css. */
const SHEET = 432
const TIMELINE = 76

const FOV = 38

/** Distance at which the globe fills nine tenths of the room left by the interface. */
function fitDistance(width: number, height: number, wide: boolean) {
  const room = wide ? Math.min(width - SHEET, height - TIMELINE) : Math.min(width, height)
  const half = Math.atan(((0.9 * room) / height) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)))
  return THREE.MathUtils.clamp(1 / Math.sin(half), 2.5, 8)
}

/** Radians per second seen from afar; slower from close by, so that the ground keeps the same pace on screen. */
const ROTATION = 0.076
/** The shadows are drawn again once the sun has moved by this much, in radians: less than a pixel on the ground. */
const SHADOW_STEP = 0.004

const UP = new THREE.Vector3(0, 1, 0)

/** Camera moves and lighting. The sun trails the camera so the visible face is always lit from the side. */
function Rig() {
  const { camera, controls } = useThree()
  const sun = useRef<THREE.DirectionalLight>(null)
  const target = useRef<THREE.Vector3 | null>(null)
  const era = useStore((s) => s.era)
  const region = useStore((s) => s.region)
  const taxon = useStore((s) => s.taxon)
  const { width, height } = useThree((s) => s.size)
  const wide = innerWidth >= 1024
  const far = fitDistance(width, height, wide)
  const lastEra = useRef<EraId | null>(null)
  const zoom = useRef<number | null>(null)

  useEffect(() => {
    const { view, data } = eraById(era)
    const found = data.regions.find((r) => r.id === region)
    const all = taxon ? (data.fossils[taxon]?.sites ?? []) : []
    const local = all.filter((s) => s.region === region)
    const sites = local.length ? local : all
    // Close enough to fill the view with the continent, never so close that its neighbours are lost.
    zoom.current = found && !taxon ? Math.min((1.9 + found.radiusDeg / 25) * (far / 3.7), far) : far
    if (found && !taxon) {
      const [lon = 0, lat = 0] = found.centre
      target.current = toVector(lon, lat)
    } else if (sites.length) {
      // Aim at the site with the most neighbours rather than at a mean that may fall in an ocean.
      const v = sites.map((s) => toVector(s.lon, s.lat))
      const score = v.map((a) => v.reduce((n, b) => n + Math.exp((a.dot(b) - 1) * 12), 0))
      target.current = (v[score.indexOf(Math.max(...score))] as THREE.Vector3).clone()
    } else {
      // Coming back from a continent only steps away from it.
      target.current = lastEra.current === era ? null : toVector(view.lon, view.lat)
    }
    lastEra.current = era
  }, [era, region, taxon, far])

  useEffect(() => {
    camera.position.setLength(far)
  }, [camera, far])

  // On wide screens the sheet covers the left and the timeline the bottom; centre the globe in what is left.
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return
    if (wide) camera.setViewOffset(width, height, -SHEET / 2, TIMELINE / 2, width, height)
    else camera.clearViewOffset()
  }, [camera, width, height, wide])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      target.current = null
      zoom.current = null
    }
    const c = controls as unknown as THREE.EventDispatcher<{ start: object; change: object }>
    // The globe keeps gliding after the hand has let go, hence 'change' as well.
    const glide = () => {
      if (!turning()) wake(300)
    }
    c.addEventListener('start', stop)
    c.addEventListener('change', glide)
    return () => {
      c.removeEventListener('start', stop)
      c.removeEventListener('change', glide)
    }
  }, [controls])

  const { side, dir, q } = useMemo(
    () => ({ side: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion() }),
    [],
  )
  /** Until when a new Earth is dissolving in, and its shadows with it. */
  const fade = useRef(0)
  const shaded = useRef({ sun: new THREE.Vector3(), sea: 0, era: '' })
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (zoom.current || target.current) wake()
    else if (turning()) {
      const near = Math.min(1, (camera.position.length() - 1) / 2.7)
      camera.position.applyAxisAngle(UP, -ROTATION * near * dt)
    }
    if (zoom.current) {
      const r = camera.position.length()
      camera.position.setLength(
        reducedMotion ? zoom.current : r + (zoom.current - r) * (1 - Math.exp(-dt * 2.6)),
      )
      if (Math.abs(zoom.current - r) < 0.005) zoom.current = null
    }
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
        b.phi = THREE.MathUtils.clamp(b.phi, 0.12, Math.PI - 0.12)
        const d = THREE.MathUtils.euclideanModulo(b.theta - a.theta + Math.PI, Math.PI * 2) - Math.PI
        a.theta += d * k
        a.phi += (b.phi - a.phi) * k
        a.radius = r
        camera.position.setFromSpherical(a)
        camera.lookAt(0, 0, 0)
        if (Math.hypot(d, b.phi - a.phi) < 0.004) target.current = null
      }
    }
    dir.copy(camera.position).normalize()
    side.crossVectors(UP, dir).normalize()
    dir.applyQuaternion(q.setFromAxisAngle(side, -0.3)).applyQuaternion(q.setFromAxisAngle(UP, -0.82))
    world.sun.value.lerp(dir, 1 - Math.exp(-dt * 3)).normalize()
    // Never stop on a sun, a sea or clouds that are still on their way. A sun that trails the slow rotation is fine.
    if (!turning() && world.sun.value.distanceTo(dir) > 0.002) wake(100)
    sun.current?.position.copy(world.sun.value).multiplyScalar(3)

    const s = useStore.getState()
    const ease = 1 - Math.exp(-dt * 5)
    world.seaLevel.value += (s.seaLevel - world.seaLevel.value) * ease
    world.clouds.value += ((s.clouds ? 1 : 0) - world.clouds.value) * ease
    if (Math.abs(s.seaLevel - world.seaLevel.value) > 1 || Math.abs(+s.clouds - world.clouds.value) > 0.005)
      wake(100)

    const last = shaded.current
    const fading = performance.now() < fade.current
    if (last.era !== s.shown) {
      last.era = s.shown ?? ''
      fade.current = performance.now() + 4000
    }
    if (
      sun.current &&
      (fading ||
        last.sun.distanceTo(world.sun.value) > SHADOW_STEP ||
        Math.abs(last.sea - world.seaLevel.value) > 1)
    ) {
      last.sun.copy(world.sun.value)
      last.sea = world.seaLevel.value
      sun.current.shadow.needsUpdate = true
    }
  })

  return (
    <>
      <directionalLight
        ref={sun}
        intensity={SUN_INTENSITY}
        color="#fff4e4"
        castShadow
        shadow-autoUpdate={false}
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
  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.1}
      rotateSpeed={0.45}
      zoomSpeed={0.6}
      minDistance={1.55}
      maxDistance={8}
      onStart={() => wake()}
      onEnd={() => wake()}
    />
  )
}

export default function Globe() {
  const [step, setStep] = useState(0)
  const start = useMemo(() => {
    const { view } = eraById(useStore.getState().era)
    return toVector(view.lon - 35, view.lat, 3.7)
  }, [])
  return (
    <Canvas
      shadows="percentage"
      camera={{ position: start, fov: FOV, near: 0.05, far: 200 }}
      frameloop="never"
      dpr={resolution(innerWidth, innerHeight, step)}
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
      <Coasts />
      <FossilSites />
      <Pointer />
      <LabelProjector />
      <Controls />
      <Pace step={step} onSlow={() => setStep(step + 1)} />
    </Canvas>
  )
}
