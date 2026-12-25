import { create } from 'zustand'
import { format, type Place, parse } from './route'

interface State extends Place {
  /** Era whose model is on screen; lags behind `era` while assets load. */
  shown: Place['era'] | null
  /** Continent under the pointer, on the globe or in a list. */
  hovered: string | null
  /** Record that led to this one; the previous entry of the browser's history. */
  from: Place | null
  /** True after a move through the history: the record then reopens as it was left. */
  returning: boolean
  clouds: boolean
  labels: boolean
  graticule: boolean
  /** Present-day coastlines at their ancient position. */
  coasts: boolean
  rotate: boolean
  /** Sea level in metres relative to the era's own; 0 is the reconstruction. */
  seaLevel: number
  error: string | null
  set: (patch: Partial<Omit<State, 'set' | 'open' | 'from' | 'returning' | keyof Place>>) => void
  /**
   * Moves to another record. Each one has its own address, so the browser's Back button works.
   * A notice closes on any move that does not name it.
   */
  open: (to: Partial<Place>) => void
}

/** Kept in the history itself, so that it follows Back, Forward and reloads. */
const from = () => (typeof history.state?.from === 'string' ? parse(history.state.from) : null)

export const useStore = create<State>((set, get) => ({
  ...(parse(location.hash) ?? { era: 'permian', region: null, taxon: null, term: null }),
  from: from(),
  returning: false,
  shown: null,
  hovered: null,
  clouds: true,
  labels: true,
  graticule: false,
  coasts: false,
  rotate: true,
  seaLevel: 0,
  error: null,
  set: (patch) => set(patch),
  open: (to) => {
    const s = get()
    const next: Place =
      to.era && to.era !== s.era ? { region: null, taxon: null, term: null, era: to.era } : s
    const place = { era: next.era, region: next.region, taxon: next.taxon, term: null, ...to }
    if (format(place) === format(s)) return
    history.pushState({ from: format(s) }, '', format(place))
    set({ ...place, from: from(), returning: false, hovered: null, error: null })
  },
}))

const follow = () => {
  const place = parse(location.hash)
  if (place) useStore.setState({ ...place, from: from(), returning: true, hovered: null, error: null })
}
addEventListener('popstate', follow)
addEventListener('hashchange', follow)
