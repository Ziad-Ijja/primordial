import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { eraById } from '../data/eras'
import { REGION_TEXTS } from '../data/regions'
import { useStore } from '../store'
import { loadEarth, type RegionMap } from './assets'
import { tooltip } from './dom'
import { toVector } from './geo'
import { world } from './materials'
import { wake } from './pace'

/** A press that moves further than this is a drag of the globe, not a click. */
const DRAG_PX = 6
const FADE = 7

function say(title: string, text: string) {
  if (tooltip.title) tooltip.title.textContent = title
  if (tooltip.text) tooltip.text.textContent = text
}

/** Finds the continent or fossil site under the pointer, and drives the highlight drawn on the ground. */
export function Pointer() {
  const { gl, camera } = useThree()
  const era = useStore((s) => s.shown)
  const map = useRef<RegionMap | null>(null)
  /** Position on the canvas in pixels, or null when the pointer is elsewhere. */
  const at = useRef<{ x: number; y: number } | null>(null)
  const { ray, ndc, unit, hit } = useMemo(
    () => ({
      ray: new THREE.Raycaster(),
      ndc: new THREE.Vector2(),
      unit: new THREE.Sphere(new THREE.Vector3(), 1.002),
      hit: new THREE.Vector3(),
    }),
    [],
  )

  useEffect(() => {
    map.current = null
    let stale = false
    if (era)
      loadEarth(era).then(
        (a) => {
          if (!stale) map.current = a.regions
        },
        () => {},
      )
    return () => {
      stale = true
    }
  }, [era])

  const find = useMemo(
    () => (p: { x: number; y: number }) => {
      const box = gl.domElement
      ndc.set((p.x / box.clientWidth) * 2 - 1, 1 - (p.y / box.clientHeight) * 2)
      ray.setFromCamera(ndc, camera)
      const s = useStore.getState()
      if (!map.current || !s.shown || !ray.ray.intersectSphere(unit, hit)) return null
      hit.normalize()
      return { region: eraById(s.shown).data.regions[map.current.at(hit)]?.id ?? null, dir: hit }
    },
    [gl, camera, ray, ndc, unit, hit],
  )

  /** Last continent pointed at. Only a change counts, so a resting mouse does not fight the keyboard. */
  const pointed = useRef<string | null>(null)

  /** Updates the tooltip and the continent pointed at. Plain HTML: moving the mouse does not redraw the globe. */
  const follow = useCallback(() => {
    const s = useStore.getState()
    const p = at.current
    const found = p && find(p)
    const under = found?.region ?? null
    if (under !== pointed.current) {
      pointed.current = under
      s.set({ hovered: under })
      gl.domElement.style.cursor = under ? 'pointer' : ''
    }

    if (tooltip.box) {
      const data = found && s.shown ? eraById(s.shown).data : null
      // A fossil site within about 1.5 degrees comes before the continent.
      const reach = Math.cos(0.012 * camera.position.length() - 0.01)
      const site =
        found && s.taxon
          ? data?.fossils[s.taxon]?.sites.find((f) => toVector(f.lon, f.lat).dot(found.dir) > reach)
          : undefined
      if (site) {
        const country =
          site.country &&
          new Intl.DisplayNames('fr', { type: 'region' }).of(ISO[site.country] ?? site.country)
        say(
          country ?? 'Site fossile',
          `${site.n} ${site.n > 1 ? 'découvertes' : 'découverte'}, entre ${site.ageMa.map((a) => a.toLocaleString('fr-FR')).join(' et ')} millions d’années`,
        )
      } else if (found?.region && s.shown) {
        const today = data?.regions.find((r) => r.id === found.region)?.today.countries.slice(0, 3)
        say(
          REGION_TEXTS[s.shown][found.region]?.name ?? '',
          `Aujourd’hui : ${today?.map((c) => c.name).join(', ')}`,
        )
      }
      const show = p && (site || (found?.region && found.region !== s.region))
      tooltip.box.style.opacity = show ? '1' : '0'
      if (p) {
        const flip = p.x > gl.domElement.clientWidth - 300
        tooltip.box.style.transform = `translate(${p.x + (flip ? -18 : 18)}px, ${p.y + 20}px)${flip ? ' translateX(-100%)' : ''}`
      }
    }
  }, [gl, camera, find])

  useEffect(() => {
    const el = gl.domElement
    let down: { x: number; y: number } | null = null
    const local = (e: PointerEvent) => ({ x: e.offsetX, y: e.offsetY })
    const move = (e: PointerEvent) => {
      at.current = e.pointerType === 'mouse' && !e.buttons ? local(e) : null
      follow()
    }
    const leave = () => {
      at.current = null
      follow()
    }
    const press = (e: PointerEvent) => {
      down = e.isPrimary ? local(e) : null
    }
    const release = (e: PointerEvent) => {
      const p = local(e)
      if (!down || e.button !== 0 || Math.hypot(p.x - down.x, p.y - down.y) > DRAG_PX) return
      const found = find(p)
      const s = useStore.getState()
      if (found && s.shown === s.era) s.open({ region: found.region, taxon: null })
    }
    const on = { pointermove: move, pointerleave: leave, pointerdown: press, pointerup: release }
    for (const [name, f] of Object.entries(on)) el.addEventListener(name, f as EventListener)
    return () => {
      for (const [name, f] of Object.entries(on)) el.removeEventListener(name, f as EventListener)
    }
  }, [gl, find, follow])

  useFrame((_, dt) => {
    // The globe may turn under a mouse that stays still.
    follow()
    const s = useStore.getState()
    const regions = s.shown ? eraById(s.shown).data.regions : []
    const ease = 1 - Math.exp(-dt * FADE)
    for (const [id, which, on] of [
      [s.hovered, world.hovered, world.hoverOn],
      [s.region, world.selected, world.selectOn],
    ] as const) {
      const i = s.shown === s.era ? regions.findIndex((r) => r.id === id) + 1 : 0
      if (i && i !== which.value) {
        which.value = i
        on.value = 0
      }
      on.value += ((i ? 1 : 0) - on.value) * ease
      if (Math.abs((i ? 1 : 0) - on.value) > 0.005) wake(100)
    }
  })
  return null
}

/** The one country code of the database that differs from ISO 3166. */
const ISO: Record<string, string> = { UK: 'GB' }
