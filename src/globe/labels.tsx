import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three/webgpu'
import { eraById } from '../data/eras'
import { useStore } from '../store'
import { toVector } from './geo'

const nodes = new Map<string, HTMLSpanElement>()

function useLabels() {
  const era = useStore((s) => s.shown)
  return useMemo(() => {
    if (!era) return []
    const e = eraById(era)
    return [
      ...e.data.continents.map((c) => ({ ...c, sea: false })),
      ...e.seas.map((s) => ({ ...s, sea: true })),
    ].map((l) => ({ ...l, key: `${era}-${l.name}`, at: toVector(l.lon, l.lat, 1.028) }))
  }, [era])
}

/** Plain DOM text laid over the canvas: crisp, selectable by assistive tech, no texture atlas. */
export function LabelLayer() {
  const labels = useLabels()
  const visible = useStore((s) => s.labels)
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" hidden={!visible}>
      {labels.map((l) => (
        <span
          key={l.key}
          ref={(el) => {
            if (el) nodes.set(l.key, el)
            return () => void nodes.delete(l.key)
          }}
          className={`map-label ${l.sea ? 'map-label-sea' : ''}`}
        >
          {l.name}
        </span>
      ))}
    </div>
  )
}

export function LabelProjector() {
  const labels = useLabels()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    const reach = 1 / camera.position.length() // cosine of the horizon
    for (const l of labels) {
      const el = nodes.get(l.key)
      if (!el) continue
      const facing = v.copy(l.at).normalize().dot(camera.position) * reach
      v.copy(l.at).project(camera)
      el.style.opacity = String(THREE.MathUtils.smoothstep(facing, reach + 0.2, reach + 0.42))
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`
    }
  })
  return null
}
