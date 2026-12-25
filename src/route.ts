import { ERAS, type EraId, eraById } from './data/eras'
import { GLOSSARY } from './data/glossary'

/** What the catalogue shows: an era, one of its continents, one of its genera, or the notice of a word. */
export interface Place {
  era: EraId
  region: string | null
  taxon: string | null
  /** Word of the glossary, read from any of the other three. */
  term: string | null
}

/** `#permian/gondwana/Eurydesma/bivalves`; all but the first are optional and unknown ones are ignored. */
export function parse(hash: string): Place | null {
  const [id, ...rest] = decodeURIComponent(hash.replace(/^#/, '')).split('/')
  const era = ERAS.find((e) => e.id === id)
  if (!era) return null
  return {
    era: era.id,
    region: rest.find((p) => era.data.regions.some((r) => r.id === p)) ?? null,
    taxon: rest.find((p) => Object.hasOwn(era.data.fossils, p)) ?? null,
    term: rest.find((p) => GLOSSARY.some((t) => t.id === p)) ?? null,
  }
}

export const format = ({ era, region, taxon, term }: Place) =>
  `#${[era, region, taxon, term].filter(Boolean).join('/')}`

export const regionOf = (era: EraId, id: string | null) => eraById(era).data.regions.find((r) => r.id === id)
