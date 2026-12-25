import { type Era, eraById } from '../../data/eras'
import { REGION_TEXTS } from '../../data/regions'
import { TAXA } from '../../data/taxa'
import { boundsOf } from '../../data/timescale'
import { useStore } from '../../store'
import { Shape } from '../figures'
import { fr, million } from '../format'
import { Kingdoms } from './Plates'
import { Prose } from './Prose'
import { Remark } from './parts'
import type { View } from './view'

/** Width of the index drawings, in hundreds of kilometres: the largest continent just fits. */
const SPAN = 130

function ThenAndNow({ era }: { era: Era }) {
  const { climate, o2Percent, co2Ratio } = era.data
  const rows = [
    ['Température moyenne', `${fr(climate.gmstC)}\u00a0°C`, '14\u00a0°C'],
    ['Oxygène dans l’air', `${fr(o2Percent.low)} à ${fr(o2Percent.high)}\u00a0%`, '21\u00a0%'],
    ['CO₂, par rapport à 1850', `×\u00a0${fr(co2Ratio, 1)}`, '×\u00a01,5'],
    ['Part de terres émergées', `${fr(climate.landPercent)}\u00a0%`, '29\u00a0%'],
  ]
  return (
    <table className="mt-8 w-full tabular-nums">
      <caption className="pb-3 text-left font-serif text-2xl leading-tight">
        La Terre, alors et aujourd’hui
      </caption>
      <thead>
        <tr className="text-right text-[0.8125rem] text-soft">
          <td />
          <th scope="col" className="pb-1.5 font-normal">
            À {fr(era.data.mapMa)}&nbsp;Ma
          </th>
          <th scope="col" className="w-24 pb-1.5 font-normal">
            Aujourd’hui
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, then, now]) => (
          <tr key={name} className="border-t border-rule text-right">
            <th scope="row" className="py-2 text-left font-normal text-soft">
              {name}
            </th>
            <td className="font-medium">{then}</td>
            <td className="text-soft">{now}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Overview({ era }: { era: Era }) {
  return (
    <>
      <h2>{era.title}</h2>
      {era.text.map((p) => (
        <p key={p} className="mt-3 text-pretty">
          <Prose>{p}</Prose>
        </p>
      ))}
      <ThenAndNow era={era} />
      <Remark label="Simulé">
        La température, l’oxygène et le CO₂ viennent de modèles publiés. {era.oxygenNote}
      </Remark>
      <Remark label="Incertain">
        <Prose>{era.caveat}</Prose>
      </Remark>
    </>
  )
}

function Continents({ era }: { era: Era }) {
  const hovered = useStore((s) => s.hovered)
  const { open, set } = useStore.getState()
  return (
    <>
      <p className="text-soft">Tous dessinés à la même échelle. Choisissez-en un ici ou sur le globe.</p>
      <ul className="mt-4 border-b border-rule">
        {era.data.regions
          .toSorted((a, b) => b.landMkm2 - a.landMkm2)
          .map((r) => (
            <li key={r.id} className="border-t border-rule">
              <button
                type="button"
                data-key={r.id}
                data-on={hovered === r.id ? '' : undefined}
                onClick={() => open({ region: r.id })}
                onPointerEnter={() => set({ hovered: r.id })}
                onPointerLeave={() => set({ hovered: null })}
                onFocus={() => set({ hovered: r.id })}
                onBlur={() => set({ hovered: null })}
                className="row grid-cols-[4rem_1fr] gap-x-5"
              >
                <Shape region={r} span={SPAN} className="size-16 text-slate" />
                <span>
                  <span className="block font-serif text-[1.375rem] leading-tight">
                    {REGION_TEXTS[era.id][r.id]?.name}
                  </span>
                  <span className="mt-0.5 block text-[0.8125rem] leading-snug text-soft">
                    {r.today.countries
                      .slice(0, 3)
                      .map((c) => c.name)
                      .join(', ')}
                    <span className="block tabular-nums">
                      {r.drowned ? 'Presque entièrement sous la mer' : million(r.landMkm2)}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
      </ul>
    </>
  )
}

function Organisms({ era }: { era: Era }) {
  return (
    <>
      <p className="text-pretty text-soft">
        Chaque fiche montre sur le globe où les fossiles ont été trouvés. Les images ne sont pas à la même
        échelle.
      </p>
      <Kingdoms
        specimens={TAXA[era.id].map((taxon) => ({
          taxon,
          era: era.id,
          sites: era.data.fossils[taxon.genus]?.sites.length ?? 0,
        }))}
      />
    </>
  )
}

export function eraView(id: Era['id']): View {
  const era = eraById(id)
  const { from, to } = boundsOf(id)
  return {
    level: 'era',
    title: era.name,
    summary: (
      <>
        <span className="block tabular-nums">
          De {fr(from, 1)} à {fr(to, 1)} millions d’années (Ma)
        </span>
        <span className="block text-soft tabular-nums">
          Globe à {fr(era.data.mapMa)}&nbsp;Ma, {era.stage}
        </span>
      </>
    ),
    chapters: [
      { id: 'overview', label: 'Époque', body: <Overview era={era} /> },
      {
        id: 'continents',
        label: 'Continents',
        count: era.data.regions.length,
        body: <Continents era={era} />,
      },
      { id: 'organisms', label: 'Organismes', count: TAXA[id].length, body: <Organisms era={era} /> },
    ],
  }
}
