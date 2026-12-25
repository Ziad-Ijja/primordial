import cambrian from './generated/cambrian.json'
import carboniferous from './generated/carboniferous.json'
import permian from './generated/permian.json'

export type EraId = 'cambrian' | 'carboniferous' | 'permian'

/** Produced by pipeline/science.py; never edited by hand. */
export interface Measured {
  id: string
  mapMa: number
  climate: { gmstC: number; landPercent: number; landIcePercent: number }
  o2Percent: { median: number; low: number; high: number }
  co2Ratio: number
  /** Age window of the fossil occurrences. */
  fossilsMa: number[]
  regions: Region[]
  /** Today's land on the Equal Earth map, as an SVG path. */
  world: string
  fossils: Record<string, Fossil>
}
interface Share {
  name: string
  percent: number
}
interface RecordRow {
  genus: string
  group: string
  collections: number
}
/** One ancient continent, measured by pipeline/regions.py. Its name and text are in regions.ts. */
export interface Region {
  id: string
  label: number[]
  centre: number[]
  radiusDeg: number
  /** True when the map shows almost none of it above the sea: figures then describe the flooded shelf. */
  drowned: boolean
  landMkm2: number
  shelfMkm2: number
  /** Southernmost and northernmost degree. */
  latitudes: number[]
  /** Area per 10 degrees of latitude, from the south pole up. */
  latitudeBands: number[]
  climate: {
    meanC: number
    acrossC: number[]
    coldestMonthC: number
    warmestMonthC: number
    rainMm: number
    dryPercent: number
    icePercent: number
  }
  topM: number | null
  silhouette: { land: string; shelf: string; box: number[] }
  today: { landMkm2: number; countries: Share[]; parts: Share[]; path: string }
  record: { collections: number; animals: RecordRow[]; plants: RecordRow[] }
}
export interface Fossil {
  attribution: string | null
  occurrences: number
  sites: {
    lon: number
    lat: number
    n: number
    country: string | null
    ageMa: number[]
    region: string | null
  }[]
}

export interface Era {
  id: EraId
  name: string
  stage: string
  title: string
  text: string[]
  caveat: string
  /** Age range of the fossil sites, matching TAXA in pipeline/science.py. */
  fossilAges: string
  /** How other published models compare with the oxygen range shown. */
  oxygenNote: string
  /** Official ICS colours of the period and of the stage of the map: header and sheet of the interface. */
  color: string
  stageColor: string
  /** Near-black of the same hue, for text on both. */
  ink: string
  seas: { name: string; lon: number; lat: number }[]
  /** Opening view. */
  view: { lon: number; lat: number }
  data: Measured
}

export const ERAS: Era[] = [
  {
    id: 'cambrian',
    name: 'Cambrien',
    stage: 'étage 4',
    title: 'La vie est dans la mer, les continents sont nus',
    text: [
      'La plupart des grands groupes d’animaux sont apparus en quelques dizaines de millions d’années. Presque tous vivent sur les plateaux marins peu profonds qui bordent Laurentia et le Gondwana.',
      'Aucune plante terrestre n’est connue avant l’Ordovicien. Les continents sont montrés en roche et en sédiments nus, sans calotte glaciaire.',
    ],
    caveat:
      'Carte la moins sûre des trois : aucun plancher océanique de cet âge n’a survécu, et la longitude des continents est mal contrainte.',
    fossilAges: '521 à 485 Ma',
    oxygenNote: 'Modélisé. Version 2018 du modèle : 2 à 11 %. Aujourd’hui : 21 %',
    color: '#7fa056',
    stageColor: '#b3ca8e',
    ink: '#12190a',
    seas: [
      { name: 'Panthalassa', lon: -120, lat: 38 },
      { name: 'Océan Iapétus', lon: -46, lat: -45 },
    ],
    view: { lon: -62, lat: -18 },
    data: cambrian,
  },
  {
    id: 'carboniferous',
    name: 'Carbonifère',
    stage: 'étage Moscovien',
    title: 'Des marais à charbon sous l’équateur, des glaces au sud',
    text: [
      'La collision de la Laurussia et du Gondwana soulève une chaîne de montagnes le long de l’équateur. À ses pieds, des forêts marécageuses de lycopsides enfouissent le carbone qui deviendra le charbon d’Europe et d’Amérique du Nord.',
      'Au même moment, une grande partie du sud du Gondwana est englacée. Le niveau marin monte et descend au rythme des glaciers.',
    ],
    caveat:
      'L’étendue des glaces est débattue : une calotte continue, comme ici d’après Scotese, ou plusieurs centres glaciaires séparés.',
    fossilAges: '323 à 299 Ma',
    oxygenNote: 'Modélisé. Autres modèles : 25 à 30 %. Aujourd’hui : 21 %',
    color: '#67a599',
    stageColor: '#c7cbb9',
    ink: '#0c1a17',
    seas: [
      { name: 'Panthalassa', lon: -130, lat: 5 },
      { name: 'Paléotéthys', lon: 52, lat: -8 },
    ],
    view: { lon: -8, lat: 4 },
    data: carboniferous,
  },
  {
    id: 'permian',
    name: 'Permien',
    stage: 'limite Sakmarien-Artinskien',
    title: 'La Pangée s’assemble et s’assèche',
    text: [
      'Presque toutes les terres forment un seul bloc qui s’étire d’un pôle à l’autre. L’intérieur, loin des océans, reçoit très peu de pluie de part et d’autre de la ceinture équatoriale.',
      'Les synapsides, lignée dont descendent les mammifères, dominent la faune terrestre. Au sud, la flore à Glossopteris colonise les terres que la glace libère.',
    ],
    caveat:
      'La simulation climatique utilisée pour cet âge est froide et sèche ; d’autres reconstructions donnent une Terre un peu plus chaude.',
    fossilAges: '299 à 272 Ma',
    oxygenNote: 'Modélisé. Autres modèles : 25 à 30 %. Aujourd’hui : 21 %',
    color: '#f04028',
    stageColor: '#e37b68',
    ink: '#210904',
    seas: [
      { name: 'Panthalassa', lon: -120, lat: 5 },
      { name: 'Paléotéthys', lon: 58, lat: -5 },
    ],
    view: { lon: -4, lat: 6 },
    data: permian,
  },
]

export const eraById = (id: EraId): Era => ERAS.find((e) => e.id === id) as Era
