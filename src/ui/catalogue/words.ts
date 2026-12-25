import { ERAS, type EraId } from '../../data/eras'
import { GLOSSARY } from '../../data/glossary'
import { REGION_TEXTS } from '../../data/regions'
import { TAXA } from '../../data/taxa'
import type { Place } from '../../route'

export interface Word {
  text: string
  to: Partial<Place>
  /** Set when the record belongs to another period than the one being read. */
  elsewhere?: string
  genus?: boolean
}

type Entry = Omit<Word, 'text'>

/** Names that lead to a record: those of the period being read win over the same name in another one. */
function entries(era: EraId) {
  const found = new Map<string, Entry>()
  for (const e of ERAS.toSorted((a, b) => +(b.id === era) - +(a.id === era))) {
    const elsewhere = e.id === era ? undefined : e.name
    const add = (name: string, entry: Entry) => {
      if (!found.has(name)) found.set(name, { ...entry, elsewhere })
    }
    for (const [region, { name }] of Object.entries(REGION_TEXTS[e.id]))
      add(name, { to: { era: e.id, region, taxon: null } })
    // From another period the continent being read no longer applies; store.open drops it.
    for (const { genus } of TAXA[e.id]) add(genus, { to: { era: e.id, taxon: genus }, genus: true })
  }
  return found
}

const NAMES = new Map(ERAS.map((e) => [e.id, entries(e.id)]))
const TERMS = GLOSSARY.map((t) => ({ to: { term: t.id }, whole: new RegExp(`^(?:${t.forms})$`, 'iu') }))

/** A common noun may open a sentence: its first letter comes in both cases. */
const eitherCase = (forms: string) =>
  forms.replace(/(^|\|)(\p{L})/gu, (_, bar, c) => `${bar}[${c.toLowerCase()}${c.toUpperCase()}]`)

/** Names keep their capital, and « Sibérie orientale » is the present-day region, not the ancient continent. */
const PROPER = [...new Set([...NAMES.values()].flatMap((m) => [...m.keys()]))].sort(
  (a, b) => b.length - a.length,
)
const LINKED = new RegExp(
  `(?<![\\p{L}-])(?:(?:${PROPER.join('|')})(?! orientale)|${GLOSSARY.map((t) => eitherCase(t.forms)).join('|')})(?![\\p{L}-])`,
  'gu',
)

const key = (e: Entry) => e.to.term ?? e.to.taxon ?? e.to.region ?? null

/** Cuts a text into plain parts and words that have a record. Each one is linked once, at its first mention. */
export function words(text: string, here: Place): (string | Word)[] {
  const parts: (string | Word)[] = []
  const seen = new Set([here.term, here.taxon ?? here.region])
  let at = 0
  for (const m of text.matchAll(LINKED)) {
    const entry = NAMES.get(here.era)?.get(m[0]) ?? TERMS.find((t) => t.whole.test(m[0]))
    if (!entry || seen.has(key(entry))) continue
    seen.add(key(entry))
    parts.push(text.slice(at, m.index), { ...entry, text: m[0] })
    at = m.index + m[0].length
  }
  return [...parts, text.slice(at)].filter((p) => p !== '')
}

/** The term a group belongs to, for the lists of associated genera. */
export const termsOf = (group: string) =>
  words(group, { era: 'cambrian', region: null, taxon: null, term: null }).flatMap((w) =>
    typeof w === 'string' || !w.to.term ? [] : [w.to.term],
  )
