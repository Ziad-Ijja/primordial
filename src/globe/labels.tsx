import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three/webgpu'
import { nodes, useLabels } from './dom'
import { toVector } from './geo'
import { wake } from './pace'

export function LabelProjector() {
  const names = useLabels()
  const labels = useMemo(() => names.map((l) => ({ ...l, at: toVector(l.lon, l.lat, 1.028) })), [names])
  // biome-ignore lint/correctness/useExhaustiveDependencies: new names have to be put in place
  useEffect(() => wake(100), [labels])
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
