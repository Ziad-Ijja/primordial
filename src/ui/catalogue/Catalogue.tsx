import { useEffect, useRef, useState } from 'react'
import { GLOSSARY } from '../../data/glossary'
import { TAXA } from '../../data/taxa'
import { regionOf } from '../../route'
import { useStore } from '../../store'
import { Chapters, PANEL_ID } from './Chapters'
import { eraView } from './eraView'
import { regionView } from './regionView'
import { Trail } from './Trail'
import { taxonView } from './taxonView'
import { termView } from './termView'
import type { View } from './view'

/** Width from which the catalogue stands beside the globe; same as Tailwind's `lg`. */
const WIDE = 1024

/** The record that matches the place in the navigation: a period, a continent, a genus or a word. */
function useView(): View {
  const era = useStore((s) => s.era)
  const region = regionOf(
    era,
    useStore((s) => s.region),
  )
  const genus = useStore((s) => s.taxon)
  const taxon = TAXA[era].find((t) => t.genus === genus)
  const word = useStore((s) => s.term)
  const term = GLOSSARY.find((t) => t.id === word)
  if (term) return termView(era, term)
  if (taxon) return taxonView(era, taxon)
  return region ? regionView(era, region) : eraView(era)
}

export function Catalogue() {
  const view = useView()
  const place = useStore((s) => [s.era, s.region, s.taxon, s.term].filter(Boolean).join('/'))
  const returning = useStore((s) => s.returning)
  const [read, setRead] = useState<Partial<Record<View['level'], string>>>({})
  // Chapter and position in which each record was left.
  const [left] = useState(() => ({ chapters: new Map<string, string>(), scrolls: new Map<string, number>() }))
  const wanted = (returning && left.chapters.get(place)) || read[view.level]
  const chapter = view.chapters.find((c) => c.id === wanted) ?? view.chapters[0]
  const tabbed = view.chapters.length > 1

  const root = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const header = useRef<HTMLElement>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const last = useRef(place)
  const scroller = () => (innerWidth >= WIDE ? root.current : document.scrollingElement)

  // On phones the page scrolls instead of the catalogue.
  useEffect(() => {
    const note = () => {
      if (innerWidth < WIDE) left.scrolls.set(last.current, scrollY)
    }
    addEventListener('scroll', note, { passive: true })
    return () => removeEventListener('scroll', note)
  }, [left])

  useEffect(() => {
    if (chapter) left.chapters.set(place, chapter.id)
  }, [left, place, chapter])

  // Going to a record starts at the top; coming back returns to the link or the entry that was opened.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroller only reads refs
  useEffect(() => {
    if (last.current === place) return
    const from = last.current
    last.current = place
    const el = root.current
    const box = scroller()
    if (!el || !box) return
    const key = from.startsWith(`${place}/`) ? from.slice(place.length + 1).split('/')[0] : null
    const back = returning || key
    const entry = back ? el.querySelector<HTMLElement>(`[data-key="${key}"], .word[href="#${from}"]`) : null
    box.scrollTop = back ? (left.scrolls.get(place) ?? 0) : 0
    ;(entry ?? heading.current)?.focus({ preventScroll: true })
  }, [place])

  /** A new chapter starts under the tabs, which stay where they are. */
  const choose = (id: string) => {
    left.chapters.set(place, id)
    setRead({ ...read, [view.level]: id })
    const box = scroller()
    if (!box || !header.current || !tabs.current) return
    const hidden = tabs.current.getBoundingClientRect().top - header.current.getBoundingClientRect().bottom
    if (hidden > 0) box.scrollTop -= hidden
  }

  return (
    <section
      ref={root}
      aria-label={view.title}
      onScroll={(e) => left.scrolls.set(place, e.currentTarget.scrollTop)}
      className="paper relative z-20 lg:absolute lg:top-0 lg:bottom-(--timeline) lg:left-0 lg:w-(--sheet) lg:overflow-y-auto lg:overscroll-contain"
    >
      <Trail />
      <header ref={header} className="px-7 pt-7 pb-5">
        <h1
          ref={heading}
          tabIndex={-1}
          data-long={view.title.length > 13 ? '' : undefined}
          className={`title ${view.genus ? 'genus' : ''}`}
        >
          {view.title}
        </h1>
        <p className="mt-3">{view.summary}</p>
      </header>
      <div ref={tabs} className="sticky top-14 z-10 bg-paper px-7 lg:top-12">
        {tabbed && <Chapters chapters={view.chapters} current={chapter?.id} onChoose={choose} />}
      </div>
      <div
        key={`${place}#${chapter?.id}`}
        id={PANEL_ID}
        {...(tabbed && { role: 'tabpanel', 'aria-label': chapter?.label })}
        className={`chapter-body px-7 pb-14 ${tabbed ? 'pt-6' : ''}`}
      >
        {chapter?.body}
      </div>
    </section>
  )
}
