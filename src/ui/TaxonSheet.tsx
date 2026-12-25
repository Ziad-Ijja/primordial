import { eraById } from '../data/eras'
import { REGION_TEXTS } from '../data/regions'
import type { Taxon } from '../data/taxa'
import { useStore } from '../store'
import { CREDITS, licenceName, Silhouette } from './figures'
import { fr, plural } from './format'

export function TaxonSheet({ taxon }: { taxon: Taxon }) {
  const era = useStore((s) => s.era)
  const { open, set } = useStore.getState()
  const { data, fossilAges } = eraById(era)
  const record = data.fossils[taxon.genus]
  const credit = CREDITS[taxon.genus]
  if (!record) return null
  const spread = data.regions
    .map((r) => ({ id: r.id, n: record.sites.filter((s) => s.region === r.id).length }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
  return (
    <>
      {credit && (
        <figure className="mb-6">
          <Silhouette genus={taxon.genus} className="h-52 w-full" />
          <figcaption className="mt-3 text-sm text-soft">
            {credit.page ? (
              <>
                {credit.kin ? `Dessin : ${credit.kin}. ` : 'Silhouette. '}
                <a href={credit.page} target="_blank" rel="noreferrer" className="link">
                  {credit.author ?? 'Auteur non précisé'}, {licenceName(credit.licence ?? '')}
                </a>
              </>
            ) : (
              'Schéma simplifié d’une feuille ou d’un rameau.'
            )}
          </figcaption>
        </figure>
      )}
      <p className="font-semibold">
        {taxon.group}
        {taxon.size && `, ${taxon.size.replace(/(\d) (?=c?m\b)/g, '$1\u00a0')}`}
      </p>
      <p className="mt-2 text-lg leading-snug text-pretty">{taxon.text}</p>
      {taxon.debate && <p className="mt-3 text-pretty text-soft">{taxon.debate}</p>}

      <h2 className="mt-9">Où l’a-t-on trouvé ?</h2>
      <p className="mt-2 text-pretty">
        <span
          className="mr-1.5 inline-block size-3 rounded-full border-3 border-black bg-white align-[-1px]"
          aria-hidden="true"
        />
        {plural(record.sites.length, 'site')} sur le globe pour{' '}
        {plural(record.occurrences, 'découverte publiée', 'découvertes publiées')}, datées de {fossilAges}{' '}
        (millions d’années).
      </p>
      <ul className="mt-3">
        {spread.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => open({ region: r.id, taxon: null })}
              onPointerEnter={() => set({ hovered: r.id })}
              onPointerLeave={() => set({ hovered: null })}
              onFocus={() => set({ hovered: r.id })}
              onBlur={() => set({ hovered: null })}
              className="row group grid-cols-[1fr_7rem_2.75rem] gap-x-3 py-1.5!"
            >
              <span>{REGION_TEXTS[era][r.id]?.name}</span>
              <span
                className="h-2 rounded-r-xs bg-current"
                style={{ width: `${(100 * r.n) / record.sites.length}%`, minWidth: 2 }}
              />
              <span className="text-right text-sm tabular-nums">{fr(r.n)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-pretty text-soft">
        Les positions sont ramenées à {fr(data.mapMa)} millions d’années. Un continent sans site n’est pas la
        preuve que ce genre y était absent.
      </p>
      <p className="mt-4 text-sm text-pretty text-soft">
        {record.attribution && <>Genre nommé par {record.attribution.replace(/[()]/g, '')}. </>}
        Texte : {taxon.source}.
      </p>
    </>
  )
}
