import type { ReactNode } from 'react'
import { eraById } from '../data/eras'
import { useStore } from '../store'
import { Sources } from './Sources'

const fr = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits })

function Row({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-4 border-t border-line py-2">
      <dt>{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
      {note && <dd className="col-span-2 text-sm text-ash">{note}</dd>}
    </div>
  )
}

export function EraPanel() {
  const era = eraById(useStore((s) => s.era))
  const { climate, o2Percent, co2Ratio, mapMa } = era.data
  return (
    <section className="scroll-quiet panel-fade px-5 py-6 lg:absolute lg:top-0 lg:left-0 lg:max-h-[calc(100%-9rem)] lg:w-[21rem] lg:overflow-y-auto lg:px-8 lg:pt-7 lg:pb-12">
      <h1 className="font-serif text-4xl leading-none font-medium" style={{ color: 'var(--era)' }}>
        {era.name}
      </h1>
      <p className="mt-2 text-ash">
        {era.stage}, il y a {mapMa} millions d’années
      </p>
      <h2 className="mt-4 font-serif text-xl leading-snug text-balance">{era.title}</h2>
      {era.text.map((p) => (
        <p key={p} className="mt-3 text-pretty text-bone/90">
          {p}
        </p>
      ))}
      <dl className="mt-4">
        <Row
          label="Température moyenne"
          value={`${fr(climate.gmstC)} °C`}
          note="Simulée. Période 1991–2020 : environ 14 °C"
        />
        <Row label="Oxygène" value={`${fr(o2Percent.low)} à ${fr(o2Percent.high)} %`} note={era.oxygenNote} />
        <Row label="CO₂" value={`× ${fr(co2Ratio, 1)}`} note="Fois le niveau préindustriel, un seul modèle" />
        <Row
          label="Terres émergées"
          value={`${fr(climate.landPercent)} %`}
          note="Aujourd’hui : 29 % du globe"
        />
      </dl>
      <p className="mt-2 border-t border-line pt-3 text-sm text-pretty text-ash">{era.caveat}</p>
      <Sources />
    </section>
  )
}
