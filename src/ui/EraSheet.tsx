import { type Era, eraById } from '../data/eras'
import { REGION_TEXTS } from '../data/regions'
import { TAXA } from '../data/taxa'
import { useStore } from '../store'
import { Shape } from './figures'
import { fr, million, plural } from './format'
import { Sources } from './Sources'
import { TaxonRow } from './TaxonRow'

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
    <>
      <table className="mt-3 w-full tabular-nums">
        <thead>
          <tr className="text-right">
            <td />
            <th scope="col" className="pb-1 font-semibold">
              Alors
            </th>
            <th scope="col" className="w-24 pb-1 font-normal text-soft">
              Aujourd’hui
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, then, now]) => (
            <tr key={name} className="border-t border-rule text-right">
              <th scope="row" className="py-1.5 text-left font-normal">
                {name}
              </th>
              <td className="font-semibold">{then}</td>
              <td className="text-soft">{now}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-pretty text-soft">
        Climat et atmosphère sont simulés, pas mesurés. {era.oxygenNote}
      </p>
    </>
  )
}

export function EraSheet() {
  const id = useStore((s) => s.era)
  const hovered = useStore((s) => s.hovered)
  const { open, set } = useStore.getState()
  const era = eraById(id)
  const regions = era.data.regions.toSorted((a, b) => b.landMkm2 - a.landMkm2)
  return (
    <>
      <h2 className="mt-0!">{era.title}</h2>
      {era.text.map((p) => (
        <p key={p} className="mt-3 text-pretty">
          {p}
        </p>
      ))}

      <h2 className="mt-9">{plural(regions.length, 'continent')} à explorer</h2>
      <p className="mt-1 text-soft">Tous dessinés à la même échelle. Choisissez-en un ici ou sur le globe.</p>
      <ul className="mt-3">
        {regions.map((r) => (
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
              className="row grid-cols-[4.5rem_1fr] gap-x-4"
            >
              <Shape region={r} span={SPAN} className="size-18" />
              <span>
                <span className="block text-lg leading-tight font-bold">{REGION_TEXTS[id][r.id]?.name}</span>
                <span className="block text-sm text-soft">
                  {r.today.countries
                    .slice(0, 3)
                    .map((c) => c.name)
                    .join(', ')}
                </span>
                <span className="block text-sm text-soft tabular-nums">
                  {r.drowned ? 'Presque entièrement sous la mer' : million(r.landMkm2)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <h2 className="mt-9">La Terre, alors et aujourd’hui</h2>
      <ThenAndNow era={era} />

      <h2 className="mt-9">{TAXA[id].length} êtres vivants à suivre</h2>
      <p className="mt-1 text-soft">Chaque fiche montre sur le globe où ses fossiles ont été trouvés.</p>
      <ul className="mt-3">
        {TAXA[id].map((t) => (
          <TaxonRow key={t.genus} taxon={t} sites={era.data.fossils[t.genus]?.sites.length ?? 0} />
        ))}
      </ul>

      <p className="mt-6 text-sm text-pretty text-soft">{era.caveat}</p>
      <Sources />
    </>
  )
}
