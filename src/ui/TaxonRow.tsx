import type { Taxon } from '../data/taxa'
import { useStore } from '../store'
import { Silhouette } from './figures'
import { fr, plural } from './format'

/** `total` is given when the list only covers one continent. */
export function TaxonRow({ taxon, sites, total }: { taxon: Taxon; sites: number; total?: number }) {
  const open = useStore((s) => s.open)
  return (
    <li className="border-t border-rule">
      <button
        type="button"
        data-key={taxon.genus}
        onClick={() => open({ taxon: taxon.genus })}
        className="row min-h-16 grid-cols-[1fr_5.5rem] gap-x-4"
      >
        <span>
          <span className="block text-lg leading-tight font-semibold italic">{taxon.genus}</span>
          <span className="block text-sm text-soft">
            {taxon.group},{' '}
            {total && total > sites ? `${fr(sites)} de ses ${plural(total, 'site')}` : plural(sites, 'site')}
          </span>
        </span>
        <Silhouette genus={taxon.genus} className="h-12 w-full" />
      </button>
    </li>
  )
}
