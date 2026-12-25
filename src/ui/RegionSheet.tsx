import { eraById, type Region } from '../data/eras'
import { REGION_TEXTS } from '../data/regions'
import { TAXA, type Taxon } from '../data/taxa'
import { useStore } from '../store'
import { LatitudeChart, Shape, TodayMap } from './figures'
import { compare, fr, latitude, million, plural } from './format'
import { Sources } from './Sources'
import { TaxonRow } from './TaxonRow'

function Fact({ name, value, note }: { name: string; value: string; note?: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-4 border-t border-rule py-2">
      <dt>{name}</dt>
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
      {note && <dd className="col-span-2 text-sm text-soft">{note}</dd>}
    </div>
  )
}

function Shares({ rows }: { rows: { name: string; percent: number }[] }) {
  return (
    <ul className="mt-2">
      {rows.map((c) => (
        <li key={c.name} className="grid grid-cols-[1fr_7rem_2.75rem] items-center gap-x-3 py-0.5">
          <span>{c.name}</span>
          <span className="h-2 bg-wash">
            <span className="block h-full rounded-r-xs bg-ink" style={{ width: `${c.percent}%` }} />
          </span>
          <span className="text-right text-sm tabular-nums">
            {c.percent < 1.5 ? '1' : fr(c.percent)}
            {'\u00a0%'}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Present-day lands: parts of the world first, then the countries that make most of it. */
function Today({ region, name, world }: { region: Region; name: string; world: string }) {
  const { parts, countries, landMkm2 } = region.today
  const several = parts.length > 1
  return (
    <>
      <h2 className="mt-9">Où est-ce aujourd’hui ?</h2>
      <div className="mt-3">
        <TodayMap
          world={world}
          region={region}
          label={`Carte du monde actuel. ${name} correspond surtout à : ${countries.map((c) => c.name).join(', ')}.`}
        />
      </div>
      {several && <Shares rows={parts} />}
      <h3 className={several ? 'mt-4 font-semibold' : 'mt-2 font-semibold'}>Pays et territoires</h3>
      <p className="text-pretty">
        {countries.map((c) => `${c.name}\u00a0(${c.percent < 1.5 ? 1 : fr(c.percent)}\u00a0%)`).join(', ')}
        {countries.reduce((n, c) => n + c.percent, 0) < 97 ? ', et d’autres.' : '.'}
      </p>
      <p className="mt-2 text-sm text-pretty text-soft">
        Pourcentages des {million(landMkm2)} de terres actuelles portées par les mêmes plaques.
      </p>
    </>
  )
}

function Living({ title, taxa, region }: { title: string; taxa: Taxon[]; region: string }) {
  const era = useStore((s) => s.era)
  const { fossils } = eraById(era).data
  const rows = taxa
    .map((taxon) => {
      const sites = fossils[taxon.genus]?.sites ?? []
      return { taxon, total: sites.length, sites: sites.filter((s) => s.region === region).length }
    })
    .filter((r) => r.sites > 0)
    .sort((a, b) => b.sites - a.sites)
  if (!rows.length) return null
  return (
    <>
      <h3 className="mt-5 mb-1 font-semibold">{title}</h3>
      <ul>
        {rows.map((r) => (
          <TaxonRow key={r.taxon.genus} {...r} />
        ))}
      </ul>
    </>
  )
}

function Reported({ title, rows }: { title: string; rows: Region['record']['animals'] }) {
  if (!rows.length) return null
  const top = rows[0]?.collections ?? 1
  return (
    <>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <ul className="mt-1">
        {rows.map((r) => (
          <li key={r.genus} className="grid grid-cols-[1fr_7rem_2.75rem] items-center gap-x-3 py-1">
            <span className="leading-tight">
              <i>{r.genus}</i> <span className="block text-sm text-soft">{r.group}</span>
            </span>
            <span className="h-2 bg-wash">
              <span
                className="block h-full rounded-r-xs bg-ink"
                style={{ width: `${(100 * r.collections) / top}%` }}
              />
            </span>
            <span className="text-right text-sm tabular-nums">{fr(r.collections)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export function RegionSheet({ region }: { region: Region }) {
  const id = useStore((s) => s.era)
  const era = eraById(id)
  const text = REGION_TEXTS[id][region.id]
  if (!text) return null
  const { climate: c, record, drowned } = region
  const [south = 0, north = 0] = region.latitudes
  const [cold = 0, hot = 0] = c.acrossC
  const taxa = TAXA[id]
  const cambrian = id === 'cambrian'
  return (
    <>
      <p className="text-lg leading-snug text-pretty">{text.text}</p>
      {text.note && <p className="mt-3 text-sm text-pretty text-soft">{text.note}</p>}

      <Today region={region} name={text.name} world={era.data.world} />

      <h2 className="mt-9">Taille et position</h2>
      <Shape region={region} className="mt-4 max-h-56 w-full" />
      <p className="mt-2 text-sm text-soft">
        Foncé : terre émergée. Clair : plateau sous moins de 200 m d’eau.
      </p>
      <dl className="mt-3">
        <Fact
          name="Terres émergées"
          value={region.landMkm2 < 0.005 ? 'aucune' : million(region.landMkm2)}
          note={region.landMkm2 < 0.05 ? undefined : compare(region.landMkm2)}
        />
        <Fact name="Plateau inondé" value={million(region.shelfMkm2)} />
        <Fact name="Limite nord" value={latitude(north)} />
        <Fact name="Limite sud" value={latitude(south)} />
        {region.topM !== null && (
          <Fact
            name="Plus hauts reliefs"
            value={`environ ${fr(region.topM)}\u00a0m`}
            note="Altitude supposée par la reconstruction"
          />
        )}
      </dl>
      <h3 className="mt-5 mb-4 font-semibold">
        {drowned ? 'Surface du plateau selon la latitude' : 'Surface des terres selon la latitude'}
      </h3>
      <LatitudeChart region={region} />

      <h2 className="mt-9">Climat simulé</h2>
      <dl className="mt-3">
        <Fact
          name="Température moyenne"
          value={`${fr(c.meanC)}\u00a0°C`}
          note={`De ${fr(cold)} à ${fr(hot)}\u00a0°C selon les lieux, en moyenne sur l’année`}
        />
        <Fact
          name="Mois le plus chaud"
          value={`${fr(c.warmestMonthC)}\u00a0°C`}
          note="Moyenne sur tout le continent, comme la ligne suivante"
        />
        <Fact name="Mois le plus froid" value={`${fr(c.coldestMonthC)}\u00a0°C`} />
        <Fact
          name="Pluie"
          value={`${fr(c.rainMm)}\u00a0mm par an`}
          note={
            c.dryPercent >= 5
              ? `Moins de 250\u00a0mm sur ${fr(c.dryPercent)}\u00a0% de la surface`
              : undefined
          }
        />
        {c.icePercent > 0 && <Fact name="Surface sous la glace" value={`${fr(c.icePercent)}\u00a0%`} />}
      </dl>
      {drowned && (
        <p className="mt-1 text-sm text-soft">
          Valeurs calculées au-dessus du plateau, faute de terre émergée.
        </p>
      )}

      <h2 className="mt-9">Faune et flore</h2>
      <Living title="Animaux" taxa={taxa.filter((t) => !t.kind)} region={region.id} />
      <Living title="Plantes" taxa={taxa.filter((t) => t.kind === 'plant')} region={region.id} />
      <Living title="Microbes" taxa={taxa.filter((t) => t.kind === 'microbe')} region={region.id} />
      {cambrian ? (
        <p className="mt-4 text-pretty">
          Pas de plantes ici : aucune plante terrestre n’est connue avant l’Ordovicien. La végétation se
          limite à des microbes et à des algues, dans la mer.
        </p>
      ) : (
        !record.plants.length && (
          <p className="mt-4 text-pretty text-soft">
            La base de données ne contient pas assez de plantes fossiles de ce continent pour en citer.
          </p>
        )
      )}

      <h2 className="mt-9">Les genres les plus signalés</h2>
      <p className="mt-1 text-sm text-pretty text-soft">
        Nombre de collections sur {fr(record.collections)}, entre {fr(era.data.fossilsMa[0] ?? 0)} et{' '}
        {fr(era.data.fossilsMa[1] ?? 0)} millions d’années. Trois genres au plus par groupe. Ce classement
        reflète aussi les endroits où l’on a le plus cherché, et les coquilles se conservent mieux que le
        reste.
      </p>
      <Reported title="Animaux" rows={record.animals} />
      <Reported title="Plantes" rows={record.plants} />

      <p className="mt-6 text-sm text-pretty text-soft">
        {plural(record.collections, 'collection fossile', 'collections fossiles')}. Texte : {text.source}.
      </p>
      <Sources />
    </>
  )
}
