import type { EraId } from '../../data/eras'
import type { Taxon } from '../../data/taxa'
import { useStore } from '../../store'
import { LEAVES, Leaf } from '../figures'
import { fr, plural } from '../format'
import { KIND, PICTURES, Thumb } from '../pictures'

export interface Specimen {
  taxon: Taxon
  era: EraId
  sites: number
  /** Given when the list only covers one continent. */
  total?: number
}

function Plate({ taxon, era, sites, total }: Specimen) {
  const open = useStore((s) => s.open)
  const picture = PICTURES[taxon.genus]?.[0]
  const note = picture?.group
    ? 'Image du groupe'
    : picture?.kind === 'reconstruction'
      ? KIND.reconstruction
      : null
  return (
    <li>
      <button
        type="button"
        data-key={taxon.genus}
        onClick={() => open({ era, taxon: taxon.genus })}
        className="plate"
      >
        {picture ? (
          <Thumb picture={picture} className="h-32 w-full" />
        ) : LEAVES.includes(taxon.genus) ? (
          <Leaf genus={taxon.genus} className="h-32 w-full text-earth" />
        ) : (
          <span className="grid h-32 w-full place-items-center bg-plate text-[0.8125rem] text-soft">
            Pas d’image libre
          </span>
        )}
        <span className="genus mt-3 block text-[1.1875rem] leading-tight">{taxon.genus}</span>
        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-soft">
          {taxon.group}
          <span className="block tabular-nums">
            {total && total > sites ? `${fr(sites)} de ses ${plural(total, 'site')}` : plural(sites, 'site')}
          </span>
          {note && <span className="block text-sage">{note}</span>}
        </span>
      </button>
    </li>
  )
}

/** Drawings two by two under a title. */
export function Plates({ title, specimens }: { title: string; specimens: Specimen[] }) {
  if (!specimens.length) return null
  return (
    <section className="not-first:mt-6">
      <h3 className="mb-2">{title}</h3>
      <ul className="plates border-b border-rule">
        {specimens.map((s) => (
          <Plate key={s.taxon.genus} {...s} />
        ))}
      </ul>
    </section>
  )
}

/** Illustrated catalogue of genera, by kingdom. */
export function Kingdoms({ specimens }: { specimens: Specimen[] }) {
  const of = (kind: Taxon['kind']) => specimens.filter((s) => s.taxon.kind === kind)
  return (
    <>
      <Plates title="Animaux" specimens={of(undefined)} />
      <Plates title="Plantes" specimens={of('plant')} />
      <Plates title="Microbes" specimens={of('microbe')} />
    </>
  )
}
