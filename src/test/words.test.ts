import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ERAS, type EraId } from '../data/eras'
import references from '../data/generated/references.json'
import { GLOSSARY } from '../data/glossary'
import { REGION_TEXTS } from '../data/regions'
import { TAXA } from '../data/taxa'
import { parse } from '../route'
import { termsOf, type Word, words } from '../ui/catalogue/words'
import { PICTURES, portrait } from '../ui/pictures'

const at = (era: EraId, region: string | null = null, taxon: string | null = null) => ({
  era,
  region,
  taxon,
  term: null,
})
const links = (text: string, here = at('carboniferous')) =>
  words(text, here).filter((w): w is Word => typeof w !== 'string')

describe('links in the texts', () => {
  it('leads words to their notice, and names to their record', () => {
    const found = links('La Laurussia porte des forêts marécageuses de lycopsides, dont Lepidodendron.')
    expect(found.map((w) => w.text)).toEqual([
      'Laurussia',
      'forêts marécageuses',
      'lycopsides',
      'Lepidodendron',
    ])
    expect(found.map((w) => w.to)).toEqual([
      { era: 'carboniferous', region: 'laurussia', taxon: null },
      { term: 'forets-a-charbon' },
      { term: 'lycopsides' },
      { era: 'carboniferous', taxon: 'Lepidodendron' },
    ])
  })

  it('never changes a text', () => {
    for (const e of ERAS)
      for (const text of [...e.text, ...Object.values(REGION_TEXTS[e.id]).map((r) => r.text)])
        expect(
          words(text, at(e.id))
            .map((w) => (typeof w === 'string' ? w : w.text))
            .join(''),
        ).toBe(text)
  })

  it('links a word once, and never to the page being read', () => {
    expect(links('Gondwana, puis Gondwana').length).toBe(1)
    expect(links('Le Gondwana', at('permian', 'gondwana'))).toEqual([])
    expect(links('Un invertébré')).toEqual([])
  })

  it('tells the ancient Siberia from the present one, and says when a link changes period', () => {
    expect(links('en Sibérie orientale')).toEqual([])
    expect(links('Baltica')[0]).toMatchObject({ elsewhere: 'Cambrien', to: { era: 'cambrian' } })
  })
})

describe('glossary', () => {
  const texts = [
    ...ERAS.flatMap((e) => [
      ...e.text,
      e.caveat,
      ...e.data.regions.flatMap((r) => [...r.record.animals, ...r.record.plants].map((g) => g.group)),
      ...Object.values(REGION_TEXTS[e.id]).flatMap((r) => [r.text, r.note ?? '']),
      ...TAXA[e.id].flatMap((t) => [t.text, t.debate ?? '', t.group]),
    ]),
    ...GLOSSARY.map((t) => t.text),
  ]
  const used = new Set(texts.flatMap((t) => links(t).map((w) => w.to.term)))

  it.each(GLOSSARY)('$id has its own address and is reached from a text', ({ id, links }) => {
    expect(GLOSSARY.filter((t) => t.id === id).length).toBe(1)
    expect(parse(`#permian/${id}`)).toEqual({ era: 'permian', region: null, taxon: null, term: id })
    expect(used).toContain(id)
    expect(links.length).toBeGreaterThan(0)
  })

  it('associates genera with their group', () => {
    expect(termsOf('Lycopside arborescent')).toEqual(['lycopsides'])
    expect(termsOf('Insecte, griffenflie')).toEqual(['insectes', 'griffenflies'])
  })
})

const GENERA = [...new Set(Object.values(TAXA).flatMap((l) => l.map((t) => t.genus)))].sort()

it('has a reference page for every genus', () => {
  expect(Object.keys(references).sort()).toEqual(GENERA)
})

it('credits every picture, all under a licence that allows reuse, and ships the files', () => {
  for (const [genus, list] of Object.entries(PICTURES)) {
    expect(GENERA).toContain(genus)
    for (const p of list) {
      expect(p.licence).toMatch(/^(CC0|CC BY(-SA)? \d|domaine public|CC-PD)/)
      expect(p.author).not.toBe('')
      expect(p.page).toMatch(/^https:\/\/commons\.wikimedia\.org\//)
      for (const dir of ['', 'small/']) expect(existsSync(`public/life/photos/${dir}${p.file}`)).toBe(true)
    }
  }
})

it('never lets a scene stand for a genus', () => {
  for (const genus of Object.keys(PICTURES)) expect(portrait(genus)?.kind).not.toBe('scene')
  // Only scenes exist for this one: its record opens on the diagram of a leaf.
  expect(portrait('Gangamopteris')).toBeUndefined()
})
