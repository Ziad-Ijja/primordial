import { useEffect, useRef } from 'react'
import { eraById } from '../data/eras'
import { TAXA } from '../data/taxa'
import { useStore } from '../store'

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export function SpeciesPanel() {
  const era = useStore((s) => s.era)
  const genus = useStore((s) => s.taxon)
  const set = useStore((s) => s.set)
  const { data, fossilAges } = eraById(era)
  const { fossils, mapMa } = data
  const taxon = TAXA[era].find((t) => t.genus === genus)
  const record = genus ? fossils[genus] : undefined
  const back = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const last = useRef<string | null>(null)

  // Keep keyboard focus with the content when the list and the sheet swap.
  useEffect(() => {
    if (genus) back.current?.focus({ preventScroll: true })
    else if (last.current)
      list.current
        ?.querySelector<HTMLButtonElement>(`[data-genus="${last.current}"]`)
        ?.focus({ preventScroll: true })
    last.current = genus
  }, [genus])

  return (
    <section className="scroll-quiet panel-fade px-5 py-6 lg:absolute lg:top-0 lg:right-0 lg:max-h-[calc(100%-9rem)] lg:w-[19rem] lg:overflow-y-auto lg:px-8 lg:pt-7 lg:pb-12">
      {taxon && record ? (
        <article>
          <button
            ref={back}
            type="button"
            onClick={() => set({ taxon: null })}
            className="min-h-8 text-ash hover:text-white"
          >
            ← Tous les fossiles
          </button>
          <h2 className="mt-3 font-serif text-2xl leading-tight font-medium italic">{taxon.genus}</h2>
          <p className="text-ash">
            {taxon.group}, {taxon.size.replace(/(\d) (?=c?m\b)/g, '$1\u00a0')}
          </p>
          <p className="mt-3 text-pretty">{taxon.text}</p>
          {taxon.debate && <p className="mt-3 text-pretty text-ash">{taxon.debate}</p>}
          <p className="mt-4 flex gap-2.5 border-t border-line pt-3">
            <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-amber" aria-hidden="true" />
            <span>
              {plural(record.sites.length, 'site', 'sites')} sur le globe,{' '}
              {plural(record.occurrences, 'occurrence', 'occurrences')} datées de {fossilAges}. Positions
              ramenées à {mapMa}&nbsp;Ma.
            </span>
          </p>
          <p className="mt-3 text-sm text-ash">
            {record.attribution && <>Genre nommé par {record.attribution.replace(/[()]/g, '')}. </>}
            {taxon.source}
          </p>
        </article>
      ) : (
        <>
          <h2 className="font-serif text-xl">Où vivaient-ils ?</h2>
          <p className="mt-1 text-ash">Choisissez un genre pour voir ses sites fossiles.</p>
          <ul ref={list} className="mt-4">
            {TAXA[era].map((t) => (
              <li key={t.genus} className="border-t border-line">
                <button
                  type="button"
                  data-genus={t.genus}
                  onClick={() => set({ taxon: t.genus })}
                  className="group grid w-full grid-cols-[1fr_auto] items-baseline gap-x-3 py-2 text-left"
                >
                  <span className="font-serif text-lg italic group-hover:text-amber">{t.genus}</span>
                  <span className="text-sm text-ash tabular-nums">
                    {plural(fossils[t.genus]?.sites.length ?? 0, 'site', 'sites')}
                  </span>
                  <span className="col-span-2 text-sm text-ash">{t.group}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
