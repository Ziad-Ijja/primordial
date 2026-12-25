import { ERAS, type Era } from '../../data/eras'
import type { Term } from '../../data/glossary'
import { TAXA } from '../../data/taxa'
import { Plates } from './Plates'
import { Prose } from './Prose'
import { References } from './parts'
import type { View } from './view'
import { termsOf } from './words'

/** Genera of the catalogue whose group is this word, those of the period being read first. */
function Associated({ era, term }: { era: Era['id']; term: Term }) {
  const lists = ERAS.toSorted((a, b) => +(b.id === era) - +(a.id === era))
    .map((e) => ({
      era: e,
      specimens: TAXA[e.id]
        .filter((t) => termsOf(t.group).includes(term.id))
        .map((taxon) => ({
          taxon,
          era: e.id,
          sites: e.data.fossils[taxon.genus]?.sites.length ?? 0,
        })),
    }))
    .filter((l) => l.specimens.length)
  if (!lists.length) return null
  return (
    <>
      <h2 className="mt-9 mb-4">Dans le catalogue</h2>
      {lists.map((l) => (
        <Plates key={l.era.id} title={l.era.name} specimens={l.specimens} />
      ))}
    </>
  )
}

export function termView(era: Era['id'], term: Term): View {
  return {
    level: 'term',
    title: term.name,
    summary: term.kind,
    chapters: [
      {
        id: 'notice',
        label: 'Notice',
        body: (
          <>
            <p className="text-base text-pretty">
              <Prose>{term.text}</Prose>
            </p>
            <References links={term.links} />
            <Associated era={era} term={term} />
          </>
        ),
      },
    ],
  }
}
