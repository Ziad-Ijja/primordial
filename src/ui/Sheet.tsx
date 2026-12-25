import { useEffect, useRef } from 'react'
import { eraById } from '../data/eras'
import { REGION_TEXTS } from '../data/regions'
import { TAXA } from '../data/taxa'
import { useStore } from '../store'
import { EraSheet } from './EraSheet'
import { Fit } from './Fit'
import { fr } from './format'
import { RegionSheet } from './RegionSheet'
import { TaxonSheet } from './TaxonSheet'

/** Width from which the sheet stands beside the globe; same as Tailwind's `lg`. */
const WIDE = 1024

/** One sheet, three depths: the period, a continent, a genus. */
export function Sheet() {
  const id = useStore((s) => s.era)
  const regionId = useStore((s) => s.region)
  const genus = useStore((s) => s.taxon)
  const open = useStore((s) => s.open)
  const era = eraById(id)
  const region = era.data.regions.find((r) => r.id === regionId)
  const taxon = TAXA[id].find((t) => t.genus === genus)
  const regionName = region && REGION_TEXTS[id][region.id]?.name
  const title = taxon?.genus ?? regionName ?? era.name
  const place = [id, regionId, genus].filter(Boolean).join('/')

  const root = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const last = useRef(place)
  const scrolls = useRef(new Map<string, number>())

  // On phones the page scrolls instead of the sheet.
  useEffect(() => {
    const note = () => {
      if (innerWidth < WIDE) scrolls.current.set(last.current, scrollY)
    }
    addEventListener('scroll', note, { passive: true })
    return () => removeEventListener('scroll', note)
  }, [])

  // Going deeper starts at the top; coming back returns to the row that was opened.
  useEffect(() => {
    if (last.current === place) return
    const from = last.current
    last.current = place
    const el = root.current
    const scroller = innerWidth >= WIDE ? el : document.scrollingElement
    if (!el || !scroller) return
    const key = from.startsWith(`${place}/`) ? from.slice(place.length + 1).split('/')[0] : null
    const row = key ? el.querySelector<HTMLElement>(`[data-key="${key}"]`) : null
    scroller.scrollTop = key ? (scrolls.current.get(place) ?? 0) : 0
    ;(row ?? heading.current)?.focus({ preventScroll: true })
  }, [place])

  return (
    <section
      ref={root}
      aria-label={title}
      onScroll={(e) => scrolls.current.set(place, e.currentTarget.scrollTop)}
      className="sheet relative z-20 lg:absolute lg:top-0 lg:bottom-(--timeline) lg:left-0 lg:w-(--sheet) lg:overflow-y-auto lg:overscroll-contain"
    >
      <header className="bg-era px-7 pt-5 pb-5">
        {region || taxon ? (
          <button
            type="button"
            onClick={() => open(taxon ? { taxon: null } : { region: null })}
            className="link -ml-1 min-h-9 px-1 font-semibold"
          >
            ← {taxon && regionName ? regionName : era.name}
          </button>
        ) : (
          <p className="min-h-9 pt-1 font-semibold">Primordial</p>
        )}
        <h1 ref={heading} tabIndex={-1} className={taxon ? 'italic' : undefined}>
          <Fit>{title}</Fit>
        </h1>
        <p className="mt-1.5 font-medium">
          {region || taxon
            ? `${era.name}, il y a ${fr(era.data.mapMa)} millions d’années`
            : `Il y a ${fr(era.data.mapMa)} millions d’années, ${era.stage}`}
        </p>
      </header>
      <div key={place} className="sheet-body px-7 pt-6 pb-12">
        {taxon ? <TaxonSheet taxon={taxon} /> : region ? <RegionSheet region={region} /> : <EraSheet />}
      </div>
    </section>
  )
}
