import type { Taxon } from '../../data/taxa'
import { useStore } from '../../store'
import { CREDITS, Silhouette } from '../figures'
import { fr, plural } from '../format'

export interface Specimen {
  taxon: Taxon
  sites: number
  /** Given when the list only covers one continent. */
  total?: number
}

function Plate({ taxon, sites, total }: Specimen) {
  const open = useStore((s) => s.open)
  return (
    <li>
      <button
        type="button"
        data-key={taxon.genus}
        onClick={() => open({ taxon: taxon.genus })}
        className="plate"
      >
        {CREDITS[taxon.genus] ? (
          <Silhouette genus={taxon.genus} className="h-22 w-full text-slate" />
        ) : (
          <span className="grid h-22 w-full place-items-center text-center text-[0.8125rem] text-soft">
            Pas d’image fiable
          </span>
        )}
        <span className="genus mt-3 block text-[1.1875rem] leading-tight">{taxon.genus}</span>
        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-soft">
          {taxon.group}
          <span className="block tabular-nums">
            {total && total > sites ? `${fr(sites)} de ses ${plural(total, 'site')}` : plural(sites, 'site')}
          </span>
        </span>
      </button>
    </li>
  )
}

const KINDS = [
  { title: 'Animaux', of: (t: Taxon) => !t.kind },
  { title: 'Plantes', of: (t: Taxon) => t.kind === 'plant' },
  { title: 'Microbes', of: (t: Taxon) => t.kind === 'microbe' },
]

/** Illustrated catalogue of genera, by kingdom. */
export function Plates({ specimens }: { specimens: Specimen[] }) {
  return KINDS.map(({ title, of }) => {
    const found = specimens.filter((s) => of(s.taxon))
    if (!found.length) return null
    return (
      <section key={title} className="not-first:mt-6">
        <h3 className="mb-2">{title}</h3>
        <ul className="plates border-b border-rule">
          {found.map((s) => (
            <Plate key={s.taxon.genus} {...s} />
          ))}
        </ul>
      </section>
    )
  })
}
