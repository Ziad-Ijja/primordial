import { useMemo } from 'react'
import { eraById } from '../data/eras'
import { REGION_TEXTS } from '../data/regions'
import { useStore } from '../store'

// The parts of the globe drawn in HTML. Nothing here may import three.js: the catalogue shows before it loads.

/** Moved on every frame by LabelProjector. */
export const nodes = new Map<string, HTMLSpanElement>()

export function useLabels() {
  const era = useStore((s) => s.shown)
  return useMemo(() => {
    if (!era) return []
    const e = eraById(era)
    return [
      ...e.data.regions.map((r) => ({
        name: REGION_TEXTS[era][r.id]?.name ?? r.id,
        lon: r.label[0] ?? 0,
        lat: r.label[1] ?? 0,
        id: r.id,
      })),
      ...e.seas.map((s) => ({ ...s, id: null })),
    ].map((l) => ({ ...l, key: `${era}-${l.name}` }))
  }, [era])
}

/** Plain DOM text laid over the canvas: crisp, no texture atlas. The catalogue lists the same names. */
export function LabelLayer() {
  const labels = useLabels()
  const visible = useStore((s) => s.labels)
  const hovered = useStore((s) => s.hovered)
  const region = useStore((s) => s.region)
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      hidden={!visible}
      aria-hidden="true"
    >
      {labels.map((l) => (
        <span
          key={l.key}
          ref={(el) => {
            if (el) nodes.set(l.key, el)
            return () => void nodes.delete(l.key)
          }}
          className={`map-label ${l.id ? '' : 'map-label-sea'}`}
          data-on={l.id !== null && (l.id === hovered || l.id === region) ? '' : undefined}
        >
          {l.name}
        </span>
      ))}
    </div>
  )
}

/** Written directly while the pointer moves; React would redraw too much. */
export const tooltip = {
  box: null as HTMLElement | null,
  title: null as HTMLElement | null,
  text: null as HTMLElement | null,
}

export function Tooltip() {
  return (
    <div
      ref={(el) => {
        tooltip.box = el
      }}
      className="tooltip"
      aria-hidden="true"
    >
      <strong
        ref={(el) => {
          tooltip.title = el
        }}
      />
      <span
        ref={(el) => {
          tooltip.text = el
        }}
      />
    </div>
  )
}
