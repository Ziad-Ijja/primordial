import { eraById } from '../../data/eras'
import { GLOSSARY } from '../../data/glossary'
import { REGION_TEXTS } from '../../data/regions'
import type { Place } from '../../route'
import { useStore } from '../../store'
import { Icon } from '../icons'
import { Sources } from '../Sources'

const nameOf = ({ era, region, taxon, term }: Place) =>
  GLOSSARY.find((t) => t.id === term)?.name ??
  taxon ??
  (region && REGION_TEXTS[era][region]?.name) ??
  eraById(era).name

/** Back to the record that led here, as it was left. */
function Back() {
  const from = useStore((s) => s.from)
  if (!from) return null
  const label = `Retour : ${nameOf(from)}`
  return (
    <button
      type="button"
      onClick={() => history.back()}
      aria-label={label}
      title={label}
      className="-ml-7 grid w-12 shrink-0 place-items-center self-stretch border-r border-rule hover:bg-wash focus-visible:-outline-offset-2"
    >
      <Icon name="back" />
    </button>
  )
}

/** Where the visitor stands, from time to organism, then the word being looked up. Each step above the current one leads back to it. */
export function Trail() {
  const era = useStore((s) => s.era)
  const region = useStore((s) => s.region)
  const taxon = useStore((s) => s.taxon)
  const term = useStore((s) => s.term)
  const open = useStore((s) => s.open)
  const above = [
    (region || taxon || term) && { name: eraById(era).name, to: { region: null, taxon: null } },
    region && (taxon || term) && { name: REGION_TEXTS[era][region]?.name ?? region, to: { taxon: null } },
    taxon && term && { name: taxon, to: {} },
  ].filter((s) => !!s)
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-rule bg-paper px-7 text-sm lg:sticky lg:top-0 lg:z-20">
      <Back />
      <nav aria-label="Fil de navigation" className="min-w-0 grow">
        <ol className="flex flex-wrap items-center whitespace-nowrap">
          <li className="font-serif text-lg leading-none">Primordial</li>
          {above.map((step) => (
            <li key={step.name} className="flex items-center">
              <svg viewBox="0 0 6 10" className="mx-2 h-2 text-earth" aria-hidden="true">
                <path d="M1 1l4 4-4 4" fill="none" stroke="currentColor" />
              </svg>
              <button type="button" onClick={() => open(step.to)} className="link min-h-9">
                {step.name}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <Sources />
    </div>
  )
}
