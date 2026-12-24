import { create } from 'zustand'
import { ERAS, type EraId } from './data/eras'

interface State {
  era: EraId
  /** Era whose model is on screen; lags behind `era` while assets load. */
  shown: EraId | null
  taxon: string | null
  clouds: boolean
  labels: boolean
  graticule: boolean
  rotate: boolean
  /** Sea level in metres relative to the era's own; 0 is the reconstruction. */
  seaLevel: number
  error: string | null
  set: (patch: Partial<Omit<State, 'set' | 'goTo'>>) => void
  goTo: (era: EraId) => void
}

const fromUrl = () => ERAS.find((e) => `#${e.id}` === location.hash)?.id

export const useStore = create<State>((set) => ({
  era: fromUrl() ?? 'permian',
  shown: null,
  taxon: null,
  clouds: true,
  labels: true,
  graticule: false,
  rotate: true,
  seaLevel: 0,
  error: null,
  set: (patch) => set(patch),
  goTo: (era) => {
    history.replaceState(null, '', `#${era}`)
    set({ era, taxon: null, error: null })
  },
}))

addEventListener('hashchange', () => {
  const era = fromUrl()
  if (era) useStore.getState().goTo(era)
})
