import { useState } from 'react'
import { type Era, eraById, type Fossil } from '../../data/eras'
import { referencesOf } from '../../data/references'
import { REGION_TEXTS } from '../../data/regions'
import type { Taxon } from '../../data/taxa'
import { useStore } from '../../store'
import { LEAVES, Leaf } from '../figures'
import { fr, plural } from '../format'
import { Caption, Label, PICTURES, type Picture, portrait, Thumb, Viewer, Whole } from '../pictures'
import { Prose } from './Prose'
import { BAR_ROW, Bar, Fact, Facts, References, Remark } from './parts'
import type { View } from './view'

/** Shown when no free photograph or reconstruction exists. */
function Drawing({ genus }: { genus: string }) {
  if (!LEAVES.includes(genus)) return null
  return (
    <figure className="mb-6">
      <div className="bg-plate px-6 py-7">
        <Leaf genus={genus} className="h-44 w-full text-earth" />
      </div>
      <figcaption className="mt-2 text-[0.8125rem] text-soft">Schéma simplifié d’une feuille.</figcaption>
    </figure>
  )
}

/** The picture that opens the record. */
function Opening({ picture, onOpen }: { picture: Picture; onOpen: () => void }) {
  return (
    <figure className="mb-6">
      <button type="button" onClick={onOpen} aria-label="Agrandir l’image" className="block">
        <Whole picture={picture} className="max-h-[26rem]" />
      </button>
      <figcaption className="mt-2 text-[0.8125rem] text-pretty text-soft">
        <Caption picture={picture} />
      </figcaption>
    </figure>
  )
}

type Open = (picture: Picture) => void

function Figure({ picture, onOpen, large }: { picture: Picture; onOpen: Open; large?: boolean }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(picture)} className="group block w-full text-left">
        <Thumb
          picture={picture}
          large={large}
          className={large ? 'h-auto max-h-96 w-auto max-w-full' : 'aspect-4/3 w-full'}
        />
        <span className="mt-1.5 block text-[0.8125rem] leading-snug text-pretty text-soft group-hover:text-ink">
          <Label picture={picture} />
        </span>
      </button>
    </li>
  )
}

/** Artists' views, large, then the evidence and what is drawn from it. */
function Gallery({ scenes, others, onOpen }: { scenes: Picture[]; others: Picture[]; onOpen: Open }) {
  if (scenes.length + others.length < 2 && !scenes.length) return null
  return (
    <>
      <h2 className="mt-9">Galerie</h2>
      {scenes.length > 0 && (
        <>
          <h3 className="mt-3">Vues d’artiste</h3>
          <p className="mt-1 text-[0.8125rem] text-pretty text-soft">
            Le décor, les couleurs et les comportements sont imaginés par leurs auteurs.
          </p>
          <ul className="mt-3 grid gap-y-5">
            {scenes.map((p) => (
              <Figure key={p.file} picture={p} onOpen={onOpen} large />
            ))}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <>
          {scenes.length > 0 && <h3 className="mt-7">Fossiles et reconstitutions</h3>}
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-5">
            {others.map((p) => (
              <Figure key={p.file} picture={p} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
    </>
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
  const [viewed, setViewed] = useState<number | null>(null)
  const all = PICTURES[taxon.genus] ?? []
  const scenes = all.filter((p) => p.kind === 'scene')
  const others = all.filter((p) => p.kind !== 'scene')
  // The viewer goes through them in the order of the page.
  const pictures = [...scenes, ...others]
  const view: Open = (p) => setViewed(pictures.indexOf(p))
  const first = portrait(taxon.genus)
  return (
    <>
      {first ? <Opening picture={first} onOpen={() => view(first)} /> : <Drawing genus={taxon.genus} />}
      <p className="text-base text-pretty">
        <Prose>{taxon.text}</Prose>
      </p>
      {taxon.debate && (
        <Remark label="En débat">
          <Prose>{taxon.debate}</Prose>
        </Remark>
      )}
      <div className="mt-6">
        <Facts>
          <Fact name="Groupe" value={<Prose>{taxon.group}</Prose>} />
          {taxon.size && <Fact name="Taille" value={taxon.size.replace(/(\d) (?=c?m\b)/g, '$1\u00a0')} />}
          <Fact name="Fossiles pris en compte" value={era.fossilAges} />
          {record.attribution && (
            <Fact
              name="Genre nommé par"
              value={record.attribution.replace(/[()]/g, '').replace(' and ', ' et ')}
            />
          )}
        </Facts>
      </div>
      <Distribution era={era} record={record} />
      <Gallery scenes={scenes} others={others} onOpen={view} />
      <References links={referencesOf(taxon.genus)} />
      <p className="mt-6 text-[0.8125rem] text-pretty text-soft">Texte : {taxon.source}.</p>
      {viewed !== null && (
        <Viewer pictures={pictures} at={viewed} onMove={setViewed} onClose={() => setViewed(null)} />
      )}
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
