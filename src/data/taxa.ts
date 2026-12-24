import type { EraId } from './eras'

export interface Taxon {
  /** Genus, also the key in the Paleobiology Database export. */
  genus: string
  group: string
  size: string
  text: string
  /** What is uncertain, when it matters. */
  debate?: string
  source: string
}

export const TAXA: Record<EraId, Taxon[]> = {
  cambrian: [
    {
      genus: 'Anomalocaris',
      group: 'Radiodonte',
      size: 'jusqu’à 38 cm environ',
      text: 'Prédateur nageur à deux appendices frontaux articulés. Ces appendices, la bouche et le corps ont d’abord été décrits comme trois animaux différents.',
      debate:
        'Ses appendices semblent trop fragiles pour briser des trilobites : il chassait plutôt des proies molles.',
      source: 'Whittington & Briggs 1985 ; Lerosey-Aubril & Pates 2018 ; Bicknell et al. 2023',
    },
    {
      genus: 'Opabinia',
      group: 'Proche des arthropodes',
      size: '4 à 7 cm',
      text: 'Cinq yeux pédonculés et une trompe souple terminée par une pince. Presque tous les spécimens viennent des schistes de Burgess.',
      source: 'Whittington 1975',
    },
    {
      genus: 'Hallucigenia',
      group: 'Lobopodien',
      size: '1 à 5 cm',
      text: 'Petit animal à pattes molles, au dos garni de longues épines.',
      debate:
        'Reconstitué à l’envers en 1977, marchant sur ses épines, puis retourné en 1991. Sa tête n’a été identifiée qu’en 2015.',
      source: 'Conway Morris 1977 ; Ramsköld & Hou 1991 ; Smith & Caron 2015',
    },
    {
      genus: 'Marrella',
      group: 'Arthropode',
      size: 'jusqu’à 2,5 cm',
      text: 'L’un des animaux les plus abondants des schistes de Burgess, connu par plus de 25 000 individus.',
      source: 'Whittington 1971 ; García-Bellido & Collins 2006',
    },
    {
      genus: 'Pikaia',
      group: 'Chordé',
      size: 'environ 4 cm',
      text: 'Nageur en forme de lame, aux muscles disposés en segments. Il compte parmi les plus anciens parents connus des vertébrés.',
      debate: 'Une étude de 2024 inverse son dos et son ventre par rapport aux reconstitutions précédentes.',
      source: 'Conway Morris & Caron 2012 ; Mussini et al. 2024',
    },
    {
      genus: 'Olenoides',
      group: 'Trilobite',
      size: 'quelques centimètres',
      text: 'Trilobite marcheur des fonds marins. Quelques spécimens conservent les pattes et les antennes, ce qui est exceptionnel.',
      source: 'Whittington 1975, 1980',
    },
  ],
  carboniferous: [
    {
      genus: 'Meganeura',
      group: 'Insecte, griffenflie',
      size: 'environ 65 à 70 cm d’envergure',
      text: 'Parent géant des libellules, découvert dans le bassin houiller de Commentry, dans l’Allier.',
      debate:
        'Le gisement est un peu plus jeune que la carte. Le lien entre taille et oxygène reste discuté.',
      source: 'Brongniart 1885 ; Nel et al. 2009',
    },
    {
      genus: 'Arthropleura',
      group: 'Myriapode',
      size: 'jusqu’à 2,6 m environ',
      text: 'Le plus grand arthropode terrestre connu. Il est documenté par des plaques, des mues et des pistes fossiles.',
      debate: 'Sa tête complète n’a été décrite qu’en 2024, sur de jeunes individus de Montceau-les-Mines.',
      source: 'Davies et al. 2022 ; Lhéritier et al. 2024',
    },
    {
      genus: 'Lepidodendron',
      group: 'Lycopside arborescent',
      size: 'plus de 30 m de haut',
      text: 'Arbre des marais à charbon, à l’écorce marquée de cicatrices en losange. Ses plus proches parents actuels, les isoètes, mesurent quelques centimètres.',
      source: 'DiMichele & Phillips 1994 ; Taylor et al. 2009',
    },
    {
      genus: 'Hylonomus',
      group: 'Reptile',
      size: 'environ 20 cm',
      text: 'Trouvé dans des souches fossiles à Joggins, en Nouvelle-Écosse. C’est l’un des plus anciens reptiles connus par des squelettes.',
      source: 'Dawson 1860 ; Carroll 1964',
    },
    {
      genus: 'Edestus',
      group: 'Holocéphale',
      size: 'plusieurs mètres',
      text: 'Poisson cartilagineux dont chaque mâchoire portait une seule rangée de dents, courbée comme une lame.',
      debate: 'Le corps est inconnu : la taille est extrapolée à partir des mâchoires.',
      source: 'Tapanila et al. 2019',
    },
    {
      genus: 'Tullimonstrum',
      group: 'Affinités inconnues',
      size: 'jusqu’à 35 cm',
      text: 'Le « monstre de Tully » n’est connu que dans l’Illinois. Il a des yeux au bout d’une barre et une longue trompe à pince.',
      debate: 'Vertébré selon une étude de 2016, probablement pas selon une analyse en 3D de 2023.',
      source: 'McCoy et al. 2016 ; Mikami et al. 2023',
    },
  ],
  permian: [
    {
      genus: 'Dimetrodon',
      group: 'Synapside',
      size: 'environ 1,7 à 4,6 m',
      text: 'Grand prédateur à voile dorsale. Ce n’est pas un dinosaure : il est plus proche des mammifères que des reptiles.',
      debate: 'Le rôle de la voile, parade ou régulation thermique, n’est pas tranché.',
      source: 'Romer & Price 1940',
    },
    {
      genus: 'Eryops',
      group: 'Temnospondyle',
      size: 'environ 2 m',
      text: 'Amphibien massif au grand crâne aplati, chasseur au bord des rivières et des lacs.',
      source: 'Sawin 1941 ; Pawley & Warren 2006',
    },
    {
      genus: 'Helicoprion',
      group: 'Holocéphale',
      size: 'plusieurs mètres',
      text: 'Poisson cartilagineux à la dentition enroulée en spirale.',
      debate:
        'La place de la spirale a été débattue plus d’un siècle. Un scanner l’a située en 2013 dans la mâchoire inférieure.',
      source: 'Tapanila et al. 2013',
    },
    {
      genus: 'Glossopteris',
      group: 'Plante à graines',
      size: 'arbres, jusqu’à 30 m environ',
      text: 'Ses feuilles en forme de langue se trouvent sur tous les continents du sud, Antarctique compris. Cette répartition a été un argument majeur en faveur du Gondwana.',
      debate:
        'Une partie des sites placés sur la glace est plus récente que la carte : les glaces avaient alors reculé.',
      source: 'McLoughlin 2011',
    },
    {
      genus: 'Mesosaurus',
      group: 'Reptile aquatique',
      size: 'environ 1 m',
      text: 'Petit reptile nageur connu seulement au Brésil, en Uruguay et en Afrique australe. Wegener y voyait une preuve que ces terres étaient jointes.',
      source: 'Wegener 1929 ; Piñeiro et al. 2012',
    },
    {
      genus: 'Diplocaulus',
      group: 'Lépospondyle',
      size: 'environ 1 m',
      text: 'Amphibien au crâne en forme de boomerang.',
      debate: 'Des essais en soufflerie suggèrent que cette tête l’aidait à s’élever dans un courant.',
      source: 'Cruickshank & Skews 1980',
    },
  ],
}
