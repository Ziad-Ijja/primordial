import { type Era, eraById, type Fossil } from '../../data/eras'
import { REGION_TEXTS } from '../../data/regions'
import type { Taxon } from '../../data/taxa'
import { useStore } from '../../store'
import { CREDITS, licenceName, Silhouette } from '../figures'
import { fr, plural } from '../format'
import { BAR_ROW, Bar, Fact, Facts, Remark } from './parts'
import type { View } from './view'

function Drawing({ genus }: { genus: string }) {
  const credit = CREDITS[genus]
  if (!credit) return null
  return (
    <figure className="mb-6">
      <div className="bg-plate px-6 py-7">
        <Silhouette genus={genus} className="h-44 w-full text-slate" />
      </div>
      <figcaption className="mt-2 text-[0.8125rem] text-soft">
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
  )
}

function Distribution({ era, record }: { era: Era; record: Fossil }) {
  const { open, set } = useStore.getState()
  const spread = era.data.regions
    .map((r) => ({ id: r.id, n: record.sites.filter((s) => s.region === r.id).length }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
  return (
    <>
      <h2 className="mt-9">Où l’a-t-on trouvé ?</h2>
      <p className="mt-2 text-pretty">
        <span
          className="mr-1.5 inline-block size-3 rounded-full border-3 border-black bg-white align-[-1px]"
          aria-hidden="true"
        />
        {plural(record.sites.length, 'site')} sur le globe pour{' '}
        {plural(record.occurrences, 'découverte publiée', 'découvertes publiées')}.
      </p>
      <ul className="mt-3">
        {spread.map((r) => (
          <li key={r.id} className="border-t border-rule">
            <button
              type="button"
              onClick={() => open({ region: r.id, taxon: null })}
              onPointerEnter={() => set({ hovered: r.id })}
              onPointerLeave={() => set({ hovered: null })}
              onFocus={() => set({ hovered: r.id })}
              onBlur={() => set({ hovered: null })}
              className={`row ${BAR_ROW}`}
            >
              <span>{REGION_TEXTS[era.id][r.id]?.name}</span>
              <Bar percent={(100 * r.n) / record.sites.length} />
              <span className="text-right text-sm tabular-nums">{fr(r.n)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Remark label="À savoir">
        Les positions sont ramenées à {fr(era.data.mapMa)} millions d’années. Un continent sans site n’est pas
        la preuve que ce genre y était absent.
      </Remark>
    </>
  )
}

function Record({ era, taxon, record }: { era: Era; taxon: Taxon; record: Fossil }) {
  return (
    <>
      <Drawing genus={taxon.genus} />
      <p className="text-base text-pretty">{taxon.text}</p>
      {taxon.debate && <Remark label="En débat">{taxon.debate}</Remark>}
      <div className="mt-6">
        <Facts>
          <Fact name="Groupe" value={taxon.group} />
          {taxon.size && <Fact name="Taille" value={taxon.size.replace(/(\d) (?=c?m\b)/g, '$1\u00a0')} />}
          <Fact name="Fossiles pris en compte" value={era.fossilAges} />
          {record.attribution && (
            <Fact name="Genre nommé par" value={record.attribution.replace(/[()]/g, '')} />
          )}
        </Facts>
      </div>
      <Distribution era={era} record={record} />
      <p className="mt-6 text-[0.8125rem] text-pretty text-soft">Texte : {taxon.source}.</p>
    </>
  )
}

export function taxonView(eraId: Era['id'], taxon: Taxon): View {
  const era = eraById(eraId)
  const record = era.data.fossils[taxon.genus]
  return {
    level: 'taxon',
    title: taxon.genus,
    genus: true,
    summary: `${taxon.group}, ${era.name}`,
    chapters: record
      ? [{ id: 'record', label: 'Fiche', body: <Record era={era} taxon={taxon} record={record} /> }]
      : [],
  }
}
