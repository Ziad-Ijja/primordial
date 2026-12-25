import genera from './generated/references.json'
import { pbdb, wiki } from './glossary'

/** Written by pipeline/references.py, which checks that every page exists. */
const GENERA = genera as Record<string, { pbdb: number; wiki: { lang: string; page: string } | null }>

/** Pages on the ancient continents, checked by hand: « Cimmérie », for one, leads to Crimea. */
const CONTINENTS: Record<string, { lang: string; page: string }> = {
  laurentia: { lang: 'fr', page: 'Laurentia' },
  baltica: { lang: 'fr', page: 'Baltica' },
  avalonia: { lang: 'fr', page: 'Avalonia' },
  gondwana: { lang: 'fr', page: 'Gondwana' },
  laurussia: { lang: 'fr', page: 'Laurussia' },
  kazakhstania: { lang: 'fr', page: 'Kazakhstania' },
  cimmeria: { lang: 'fr', page: 'Plaque cimmérienne' },
  siberia: { lang: 'en', page: 'Siberia (continent)' },
}

/** The plate model behind every outline, then a page on the continent where a reliable one exists. */
export function referencesOfRegion(region: string) {
  const page = CONTINENTS[region]
  return [
    { name: 'Modèle de plaques PALEOMAP (en anglais)', url: 'https://doi.org/10.5281/zenodo.10596610' },
    ...(page ? [wiki(page.page, 'Wikipédia', page.lang)] : []),
  ]
}

export function referencesOf(genus: string) {
  const g = GENERA[genus]
  if (!g) return []
  return [pbdb(g.pbdb), ...(g.wiki ? [wiki(g.wiki.page, 'Wikipédia', g.wiki.lang)] : [])]
}
