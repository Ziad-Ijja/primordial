import type { EraId } from './eras'

export interface RegionText {
  name: string
  text: string
  /** What is uncertain, or how to read the figures. */
  note?: string
  source: string
}

const MAP = 'Scotese & Wright 2018'

/** Keys match plates.REGIONS in the pipeline. */
export const REGION_TEXTS: Record<EraId, Record<string, RegionText>> = {
  cambrian: {
    laurentia: {
      name: 'Laurentia',
      text: 'Le socle de l’Amérique du Nord et du Groenland, isolé sous les tropiques. Une mer peu profonde en couvre plus de la moitié. Les schistes de Burgess, au Canada, se sont formés au pied de son plateau marin.',
      source: MAP,
    },
    baltica: {
      name: 'Baltica',
      text: 'Le socle de la Scandinavie et de la plaine russe, alors dans l’hémisphère Sud. Sur ses fonds marins pauvres en oxygène se déposent les schistes alunifères de Suède, riches en agnostides.',
      source: `${MAP} ; Eriksson & Horn 2017`,
    },
    avalonia: {
      name: 'Avalonia',
      text: 'Un ruban de croûte encore collé au Gondwana, près du pôle Sud. L’Atlantique l’a coupé en deux bien plus tard : on retrouve les mêmes trilobites Paradoxides au pays de Galles et à Terre-Neuve.',
      note: 'Son étendue vers l’Allemagne et la Pologne est celle du modèle de plaques PALEOMAP ; elle varie selon les auteurs.',
      source: `${MAP} ; Scotese 2016`,
    },
    siberia: {
      name: 'Sibérie',
      text: 'Un continent à part, posé sur l’équateur et noyé à près des trois quarts sous une mer chaude. Peu avant la date de la carte, des éponges calcaires, les archéocyathes, y ont bâti certains des premiers récifs animaux connus.',
      source: `${MAP} ; Zhuravlev et al. 2015`,
    },
    gondwana: {
      name: 'Gondwana',
      text: 'Le plus grand continent de l’époque. Il réunit les futures Afrique, Amérique du Sud, Antarctique, Australie, Inde et Arabie, avec une partie du sud de l’Europe. Il va du pôle Sud jusqu’au-delà du tropique nord.',
      note: 'Sur une telle étendue, la moyenne de température dit peu de chose : regardez plutôt les écarts d’un lieu à l’autre.',
      source: MAP,
    },
    'north-china': {
      name: 'Chine du Nord',
      text: 'Un petit bloc équatorial, aux deux tiers sous la mer. Ses calcaires livrent des trilobites que l’on trouve peu ailleurs, comme Blackwelderia.',
      note: 'La terre émergée visible ici est à cheval sur les blocs de Chine du Nord et du Sud ; leur limite est approximative.',
      source: MAP,
    },
    'south-china': {
      name: 'Chine du Sud',
      text: 'Un plateau marin aux eaux chaudes, au bord du Gondwana. Le gisement de Chengjiang, au Yunnan, y a conservé des animaux à corps mou, dont Haikouichthys, l’un des plus anciens vertébrés connus.',
      note: 'Le modèle déplace l’Indochine avec la Chine du Sud : elle est donc comptée ici.',
      source: `${MAP} ; Shu et al. 2003`,
    },
    tarim: {
      name: 'Tarim',
      text: 'Le futur désert du Taklamakan, entièrement sous une mer peu profonde sur cette carte.',
      note: 'Très peu de gisements de cet âge sont enregistrés : la liste des fossiles reflète surtout ce manque.',
      source: MAP,
    },
  },
  carboniferous: {
    laurussia: {
      name: 'Laurussia',
      text: 'Laurentia, Baltica et Avalonia ne font plus qu’un. En heurtant le Gondwana, ce continent se plisse le long de l’équateur. Dans les plaines humides voisines poussent les forêts à charbon d’Europe et d’Amérique du Nord.',
      note: 'C’est de loin le continent le mieux fouillé : le nombre de fossiles y mesure aussi l’intensité des recherches.',
      source: `${MAP} ; DiMichele & Phillips 1994`,
    },
    gondwana: {
      name: 'Gondwana',
      text: 'Le plus grand des continents, en partie sous la glace. Ses côtes froides abritent une faune marine particulière, dont le brachiopode Levipustula, trouvé en Argentine et en Australie.',
      note: 'L’étendue de la glace est débattue : calotte continue ou plusieurs centres séparés.',
      source: `${MAP} ; Cisterna & Sterren 2008`,
    },
    siberia: {
      name: 'Sibérie',
      text: 'Partie de l’équateur, la Sibérie a gagné les latitudes moyennes du nord. Elle porte une végétation à part, la flore de l’Angara, sans les grands marais tropicaux de Laurussia.',
      source: `${MAP} ; Naugolnykh 2014`,
    },
    kazakhstania: {
      name: 'Kazakhstania',
      text: 'Un continent assemblé à partir d’arcs volcaniques et de petits blocs, coincé entre la Laurussia et la Sibérie. Leur rencontre soulève l’Oural et ferme les mers qui les séparaient.',
      note: 'La date de la collision est discutée : elle s’étale du Carbonifère au Permien.',
      source: `${MAP} ; Wilhem et al. 2012`,
    },
    amuria: {
      name: 'Amurie',
      text: 'La Mongolie orientale et la Mandchourie, encore séparées de la Sibérie par un océan.',
      note: 'Quatre collections fossiles seulement dans la base de données pour cette période.',
      source: MAP,
    },
    tarim: {
      name: 'Tarim',
      text: 'Un petit bloc des tropiques du Nord, bordé de mers à brachiopodes. Choristites, commun près de Moscou, vivait aussi sur ses rivages.',
      source: `${MAP} ; Chen & Shi 2000`,
    },
    'north-china': {
      name: 'Chine du Nord',
      text: 'Une île-continent tropicale. À Xiaheyan, dans le Ningxia, des argiles ont conservé des insectes par milliers, dont Shenzhousia, un très grand parent des libellules.',
      note: 'L’âge exact de Xiaheyan est discuté, entre 320 et 307 millions d’années environ.',
      source: `${MAP} ; Li et al. 2013 ; Trümper et al. 2020`,
    },
    'south-china': {
      name: 'Chine du Sud',
      text: 'Un plateau inondé près de l’équateur, avec quelques îles. Coraux et brachiopodes vivent dans ses eaux chaudes et claires.',
      note: 'Le modèle déplace l’Indochine avec la Chine du Sud : elle est donc comptée ici.',
      source: MAP,
    },
  },
  permian: {
    laurussia: {
      name: 'Laurussia',
      text: 'La moitié nord de la Pangée. Les marais à charbon y reculent, les conifères gagnent les plaines à saison sèche. Dimetrodon et Eryops vivent dans les deltas de l’actuel Texas, tout près de l’équateur.',
      note: 'Soudée au Gondwana : la limite tracée est la suture entre les deux, au cœur de la chaîne de montagnes.',
      source: `${MAP} ; DiMichele 2014`,
    },
    gondwana: {
      name: 'Gondwana',
      text: 'La moitié sud de la Pangée sort d’une longue glaciation. La flore à Glossopteris gagne les terres libérées, tandis que le bivalve Eurydesma prospère dans les mers froides, de l’Argentine à l’Australie.',
      note: 'La glace figurée couvre près de la moitié des terres ; la simulation est l’une des plus froides de la série. La moyenne cache des écarts de plus de 80 °C entre le pôle et l’équateur.',
      source: `${MAP} ; Runnegar 1979`,
    },
    siberia: {
      name: 'Sibérie',
      text: 'Soudée à la Kazakhstania, elle forme la corne nord-est de la Pangée. Ses forêts de climat froid sont dominées par des cordaïtales comme Rufloria, ses mers froides par le brachiopode Jakutoproductus.',
      source: `${MAP} ; Naugolnykh 2014 ; Makoshin & Kutygin 2020`,
    },
    kazakhstania: {
      name: 'Kazakhstania',
      text: 'Prise entre l’Oural et la Sibérie, elle a vu se fermer les mers qui l’entouraient. La simulation donne un intérieur sec, loin de toute mer.',
      source: `${MAP} ; Wilhem et al. 2012`,
    },
    amuria: {
      name: 'Amurie',
      text: 'La Mongolie orientale et la Mandchourie, au large de la Sibérie. Rufloria et Cordaites y composent une flore très proche de celle de la Sibérie.',
      source: MAP,
    },
    tarim: {
      name: 'Tarim',
      text: 'Au moment même de cette carte, vers 290 millions d’années, des volcans couvrent le Tarim de basalte sur plus de 200 000 km². Ces coulées sont aujourd’hui enfouies sous le désert du Taklamakan.',
      note: 'La surface d’origine est mal connue : elle est déduite de forages et de mesures géophysiques.',
      source: `${MAP} ; Li et al. 2012`,
    },
    'north-china': {
      name: 'Chine du Nord',
      text: 'Une île-continent où poussent encore les forêts à charbon, en recul en Europe et en Amérique. À Wuda, en Mongolie-Intérieure, une pluie de cendres a figé une forêt sur place il y a 298 millions d’années.',
      source: `${MAP} ; Wang et al. 2012`,
    },
    'south-china': {
      name: 'Chine du Sud',
      text: 'Une plate-forme équatoriale presque entièrement sous l’eau, où s’accumulent des calcaires riches en coraux coloniaux comme Polythecalis.',
      note: 'Le modèle déplace l’Indochine avec la Chine du Sud : elle est donc comptée ici.',
      source: `${MAP} ; Huang 1932`,
    },
    cimmeria: {
      name: 'Cimmérie',
      text: 'Un ruban de terres en train de quitter le Gondwana, presque tout entier sous la mer : futurs Iran du Nord, Afghanistan, Tibet, Birmanie et Malaisie. Ses fossiles d’eau froide datent d’avant sa dérive vers l’équateur.',
      note: 'Dans le modèle, la séparation commence entre 310 et 300 millions d’années ; d’autres auteurs la placent plus tard.',
      source: `${MAP} ; Muttoni et al. 2009`,
    },
  },
}
