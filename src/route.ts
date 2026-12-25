import { ERAS, type EraId, eraById } from './data/eras'

/** What the sheet shows: an era, one of its continents, or one of its genera (opened from either). */
export interface Place {
  era: EraId
  region: string | null
  taxon: string | null
}

/** `#permian/gondwana/Eurydesma`; the last two parts are optional and unknown ones are ignored. */
export function parse(hash: string): Place | null {
  const [id, ...rest] = decodeURIComponent(hash.replace(/^#/, '')).split('/')
  const era = ERAS.find((e) => e.id === id)
  if (!era) return null
  return {
    era: era.id,
    region: rest.find((p) => era.data.regions.some((r) => r.id === p)) ?? null,
    taxon: rest.find((p) => Object.hasOwn(era.data.fossils, p)) ?? null,
  }
}

export const format = ({ era, region, taxon }: Place) => `#${[era, region, taxon].filter(Boolean).join('/')}`

export const regionOf = (era: EraId, id: string | null) => eraById(era).data.regions.find((r) => r.id === id)
