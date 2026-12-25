import { type Era, eraById, type Region } from '../../data/eras'
import { referencesOfRegion } from '../../data/references'
import { REGION_TEXTS, type RegionText } from '../../data/regions'
import { TAXA } from '../../data/taxa'
import { LatitudeChart, Shape, TodayMap } from '../figures'
import { compare, fr, latitude, million, plural } from '../format'
import { Kingdoms } from './Plates'
import { Prose } from './Prose'
import { BAR_ROW, Bar, Fact, Facts, References, Remark } from './parts'
import type { View } from './view'

interface Props {
  era: Era
  region: Region
  text: RegionText
}

const share = (percent: number) => `${percent < 1.5 ? 1 : fr(percent)}\u00a0%`

/** Present-day lands: parts of the world first, then the countries that make most of it. */
function Today({ era, region, text }: Props) {
  const { parts, countries, landMkm2 } = region.today
  return (
    <>
      <h2 className="mt-8">Où est-ce aujourd’hui ?</h2>
      <div className="mt-3">
        <TodayMap
          world={era.data.world}
          region={region}
          label={`Carte du monde actuel. ${text.name} correspond surtout à : ${countries.map((c) => c.name).join(', ')}.`}
        />
      </div>
      {parts.length > 1 && (
        <ul className="mt-3">
          {parts.map((c) => (
            <li key={c.name} className={`${BAR_ROW} py-0.5`}>
              <span>{c.name}</span>
              <Bar percent={c.percent} />
              <span className="text-right text-sm tabular-nums">{share(c.percent)}</span>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-4">Pays et territoires</h3>
      <p className="text-pretty">
        {countries.map((c) => `${c.name}\u00a0(${share(c.percent)})`).join(', ')}
        {countries.reduce((n, c) => n + c.percent, 0) < 97 ? ', et d’autres.' : '.'}
      </p>
      <p className="mt-2 text-[0.8125rem] text-pretty text-soft">
        Pourcentages des {million(landMkm2)} de terres actuelles portées par les mêmes plaques.
      </p>
    </>
  )
}

function Overview(props: Props) {
  const { text } = props
  return (
    <>
      <p className="text-base text-pretty">
        <Prose>{text.text}</Prose>
      </p>
      {text.note && (
        <Remark label="À savoir">
          <Prose>{text.note}</Prose>
        </Remark>
      )}
      <Today {...props} />
      <References links={referencesOfRegion(props.region.id)} />
      <p className="mt-6 text-[0.8125rem] text-soft">Texte : {text.source}.</p>
    </>
  )
}

function Geography({ region }: Props) {
  const [south = 0, north = 0] = region.latitudes
  return (
    <>
      <Shape region={region} className="max-h-56 w-full text-slate" />
      <p className="mt-3 text-[0.8125rem] text-soft">
        Foncé : terre émergée. Clair : plateau sous moins de 200 m d’eau.
      </p>
      <Facts>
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
      </Facts>
      <h3 className="mt-7 mb-5">
        {region.drowned ? 'Surface du plateau selon la latitude' : 'Surface des terres selon la latitude'}
      </h3>
      <LatitudeChart region={region} />
    </>
  )
}

function Climate({ region: { climate: c, drowned } }: Props) {
  const [cold = 0, hot = 0] = c.acrossC
  return (
    <>
      <h2>Climat simulé</h2>
      <Facts>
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
      </Facts>
      <Remark label="Simulé">
        Ces valeurs viennent d’une simulation climatique publiée.
        {drowned && ' Elles sont calculées au-dessus du plateau, faute de terre émergée.'}
      </Remark>
    </>
  )
}

function Reported({ title, rows }: { title: string; rows: Region['record']['animals'] }) {
  if (!rows.length) return null
  const top = rows[0]?.collections ?? 1
  return (
    <>
      <h3 className="mt-5 mb-1">{title}</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.genus} className={`${BAR_ROW} border-t border-rule py-1.5`}>
            <span className="leading-tight">
              <span className="genus text-[1.0625rem]">
                <Prose>{r.genus}</Prose>
              </span>
              <span className="block text-[0.8125rem] text-soft">
                <Prose>{r.group}</Prose>
              </span>
            </span>
            <Bar percent={(100 * r.collections) / top} />
            <span className="text-right text-sm tabular-nums">{fr(r.collections)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Genera of the catalogue found on this continent, the most widespread there first. */
const livingOn = (era: Era, region: Region) =>
  TAXA[era.id]
    .map((taxon) => {
      const sites = era.data.fossils[taxon.genus]?.sites ?? []
      return {
        taxon,
        era: era.id,
        total: sites.length,
        sites: sites.filter((s) => s.region === region.id).length,
      }
    })
    .filter((s) => s.sites > 0)
    .sort((a, b) => b.sites - a.sites)

function Life({ era, region }: Props) {
  const { record } = region
  const [from = 0, to = 0] = era.data.fossilsMa
  return (
    <>
      <Kingdoms specimens={livingOn(era, region)} />
      {era.id === 'cambrian' ? (
        <p className="mt-5 text-pretty">
          <Prose>
            {
              'Pas de plantes ici : aucune plante terrestre n’est connue avant l’Ordovicien. La végétation se limite à des microbes et à des algues, dans la mer.'
            }
          </Prose>
        </p>
      ) : (
        !record.plants.length && (
          <p className="mt-5 text-pretty text-soft">
            La base de données ne contient pas assez de plantes fossiles de ce continent pour en citer.
          </p>
        )
      )}

      <h2 className="mt-9">Les genres les plus signalés</h2>
      <p className="mt-2 text-pretty text-soft">
        Nombre de collections sur {fr(record.collections)}, entre {fr(from)} et {fr(to)} millions d’années.
        Trois genres au plus par groupe.
      </p>
      <Reported title="Animaux" rows={record.animals} />
      <Reported title="Plantes" rows={record.plants} />
      <Remark label="Biais">
        Ce classement dépend aussi des endroits où l’on a le plus cherché. Les coquilles, qui se conservent
        mieux, y sont surreprésentées.
      </Remark>
    </>
  )
}

export function regionView(eraId: Era['id'], region: Region): View {
  const era = eraById(eraId)
  const text = REGION_TEXTS[eraId][region.id] ?? { name: region.id, text: '', source: '' }
  const props = { era, region, text }
  return {
    level: 'region',
    title: text.name,
    summary: (
      <>
        <span className="block tabular-nums">
          {region.drowned ? 'Presque entièrement sous la mer' : million(region.landMkm2)}
        </span>
        <span className="block text-soft tabular-nums">
          {plural(region.record.collections, 'collection fossile', 'collections fossiles')}
        </span>
      </>
    ),
    chapters: [
      { id: 'overview', label: 'Aperçu', body: <Overview {...props} /> },
      { id: 'geography', label: 'Géographie', body: <Geography {...props} /> },
      { id: 'climate', label: 'Climat', body: <Climate {...props} /> },
      { id: 'life', label: 'Faune et flore', body: <Life {...props} /> },
    ],
  }
}
