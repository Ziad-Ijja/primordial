import type { EraId } from './eras'

export interface Taxon {
  /** Genus, also the key in the Paleobiology Database export. */
  genus: string
  group: string
  /** Animal unless stated otherwise. */
  kind?: 'plant' | 'microbe'
  size?: string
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
      text: 'Trilobite qui marchait sur le fond de la mer. Quelques spécimens ont gardé leurs pattes et leurs antennes, ce qui est rare chez les trilobites.',
      source: 'Whittington 1975, 1980',
    },
    {
      genus: 'Olenellus',
      group: 'Trilobite',
      size: 'environ 5 cm',
      text: 'Trilobite à tête large et à épines longues, sans les lignes de suture qui aidaient les autres à muer. Il sert de repère pour reconnaître les roches de Laurentia.',
      source: 'Palmer & Repina 1993',
    },
    {
      genus: 'Paradoxides',
      group: 'Trilobite',
      size: 'jusqu’à 37 cm',
      text: 'L’un des plus grands trilobites de son temps. Commun en Avalonia, en Baltica et au bord du Gondwana, il est presque absent de Laurentia : un indice classique que des océans séparaient ces terres.',
      source: 'Salter 1863 ; Brongniart 1822',
    },
    {
      genus: 'Redlichia',
      group: 'Trilobite',
      size: 'jusqu’à 25 cm',
      text: 'Commun en Chine et en Australie. L’espèce géante de l’île Kangourou, Redlichia rex, avait des pattes épineuses capables de broyer des coquilles.',
      source: 'Holmes et al. 2020',
    },
    {
      genus: 'Agnostus',
      group: 'Agnostide',
      size: 'environ 1 cm',
      text: 'Minuscule animal à deux boucliers presque identiques, qui pouvait s’enrouler. En Suède, des nodules calcaires ont conservé ses pattes en trois dimensions.',
      debate:
        'Longtemps classé parmi les trilobites, il en serait plutôt un cousin ; la question reste discutée.',
      source: 'Müller & Walossek 1987 ; Moysiuk & Caron 2019',
    },
    {
      genus: 'Blackwelderia',
      group: 'Trilobite',
      text: 'Trilobite épineux de la fin du Cambrien moyen, surtout trouvé dans les calcaires de Chine du Nord.',
      debate: 'Il est un peu plus récent que la carte, de dix millions d’années environ.',
      source: 'Walcott 1906',
    },
    {
      genus: 'Naraoia',
      group: 'Arthropode',
      size: '3 à 9 cm selon l’espèce',
      text: 'Proche parent des trilobites, mais sans carapace minéralisée : deux boucliers souples couvrent son corps. Connu à la fois au Canada et en Chine.',
      source: 'Zhang, Shu & Erwin 2007',
    },
    {
      genus: 'Haikouichthys',
      group: 'Vertébré primitif',
      size: 'environ 2,5 cm',
      text: 'Plus de 500 spécimens, tous trouvés près de Kunming, montrent des yeux et des éléments de vertèbres. C’est l’un des plus anciens vertébrés connus.',
      source: 'Shu et al. 1999, 2003',
    },
    {
      genus: 'Archaeocyathus',
      group: 'Archéocyathe',
      text: 'Éponge calcaire en forme de coupe. Avec des microbes, son groupe a bâti certains des premiers récifs animaux connus.',
      debate: 'Presque tout le groupe avait disparu à la date de la carte.',
      source: 'Rowland & Gangloff 1988 ; Zhuravlev et al. 2015',
    },
    {
      genus: 'Epiphyton',
      kind: 'microbe',
      group: 'Microbe calcifié',
      text: 'Petits buissons calcaires microscopiques, soudés les uns aux autres. Ils cimentaient les récifs. De toute la liste du Cambrien, c’est le seul à vivre de lumière.',
      debate: 'Cyanobactérie ou algue rouge : sa nature n’est pas tranchée.',
      source: 'Bornemann 1886',
    },
  ],
  carboniferous: [
    {
      genus: 'Meganeura',
      group: 'Insecte, griffenflie',
      size: 'environ 65 à 70 cm d’envergure',
      text: 'Parent géant des libellules, découvert dans le bassin houiller de Commentry, dans l’Allier.',
      debate:
        'Le gisement est un peu plus jeune que la carte. On a expliqué sa grande taille par un air plus riche en oxygène, ce qui reste discuté.',
      source: 'Brongniart 1885 ; Nel et al. 2009',
    },
    {
      genus: 'Arthropleura',
      group: 'Myriapode',
      size: 'jusqu’à 2,6 m environ',
      text: 'Le plus grand arthropode terrestre connu. On le connaît par des plaques, des mues et des pistes fossiles.',
      debate: 'Sa tête complète n’a été décrite qu’en 2024, sur de jeunes individus de Montceau-les-Mines.',
      source: 'Davies et al. 2022 ; Lhéritier et al. 2024',
    },
    {
      genus: 'Lepidodendron',
      kind: 'plant',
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
    {
      genus: 'Shenzhousia',
      group: 'Insecte, griffenflie',
      size: 'environ 45 à 50 cm d’envergure',
      text: 'Cousin chinois de Meganeura, trouvé à Xiaheyan, dans le Ningxia. Il montre que des insectes géants vivaient aussi hors d’Europe et d’Amérique.',
      source: 'Zhang et al. 2006 ; Li et al. 2013',
    },
    {
      genus: 'Levipustula',
      group: 'Brachiopode',
      text: 'Coquillage à deux valves qui vivait dans des mers froides. On le trouve dans des sédiments liés aux glaciers du Gondwana, surtout en Argentine et en Australie.',
      debate: 'Une partie des coquilles australiennes a été reclassée dans un genre voisin, Lanipustula.',
      source: 'Cisterna & Sterren 2008',
    },
    {
      genus: 'Choristites',
      group: 'Brachiopode',
      text: 'Coquille ailée, posée sur le fond de mers chaudes et peu profondes. Décrite près de Moscou, on la suit jusqu’en Chine et au Japon.',
      source: 'Fischer de Waldheim 1825 ; Chen & Shi 2000',
    },
    {
      genus: 'Cancelloceras',
      group: 'Ammonoïde',
      text: 'Céphalopode à coquille enroulée, parent lointain des calmars. Les ammonoïdes évoluaient vite : leurs espèces servent à dater les roches marines.',
      source: 'Ruzhencev & Bogoslovskaya 1978 ; Nikolaeva & Kullmann 1995',
    },
    {
      genus: 'Calamites',
      kind: 'plant',
      group: 'Prêle géante',
      size: '10 à 20 m de haut',
      text: 'Prêle de la taille d’un arbre, au bord des rivières et des lacs. Ses tiges souterraines produisaient des bosquets entiers de clones.',
      source: 'Taylor et al. 2009',
    },
    {
      genus: 'Cordaites',
      kind: 'plant',
      group: 'Cordaïtale',
      size: '10 à 30 m de haut',
      text: 'Arbre aux longues feuilles en lanière, proche des conifères. Il poussait dans les marais comme sur des terrains plus secs.',
      source: 'Taylor et al. 2009',
    },
    {
      genus: 'Angaropteridium',
      kind: 'plant',
      group: 'Plante à graines',
      text: 'Feuillage typique de la flore de l’Angara, celle des latitudes moyennes du nord, très différente de celle des marais tropicaux.',
      source: 'Zalessky 1932',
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
      kind: 'plant',
      group: 'Plante à graines',
      size: 'arbres, jusqu’à 30 m environ',
      text: 'Ses feuilles en forme de langue se trouvent sur tous les continents du sud, Antarctique compris. Cette répartition a servi d’argument pour réunir ces terres en un seul continent, le Gondwana.',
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
    {
      genus: 'Edaphosaurus',
      group: 'Synapside',
      size: '1 à 3,3 m',
      text: 'Herbivore à voile dorsale, contemporain de Dimetrodon. Ses dents en plaques broyaient les végétaux, et les épines de sa voile portaient des barres transversales.',
      debate: 'Le rôle de la voile reste débattu.',
      source: 'Romer & Price 1940',
    },
    {
      genus: 'Seymouria',
      group: 'Proche des amniotes',
      size: 'environ 60 cm',
      text: 'Adulte, il vivait à terre et ressemblait à un reptile. Mais ses larves étaient aquatiques : ce n’était pas un reptile. Connu surtout au Texas et en Allemagne.',
      source: 'Berman & Martens 1993 ; Klembara 2007',
    },
    {
      genus: 'Eurydesma',
      group: 'Bivalve',
      text: 'Bivalve à coquille épaisse des mers froides, typique des dépôts glaciaires. On le trouve en Australie, en Inde, en Afrique australe et en Argentine, alors voisines.',
      source: 'Morris 1845 ; Runnegar 1979',
    },
    {
      genus: 'Agathiceras',
      group: 'Ammonoïde',
      text: 'Céphalopode à coquille finement striée, répandu de la Sicile à l’Oural et au Texas. Sa large répartition aide à comparer l’âge de roches très éloignées.',
      source: 'Gemmellaro 1887',
    },
    {
      genus: 'Jakutoproductus',
      group: 'Brachiopode',
      text: 'Coquillage des mers froides du nord, abondant dans les monts de Verkhoïansk, en Sibérie orientale.',
      source: 'Kashirtsev 1959 ; Makoshin & Kutygin 2020',
    },
    {
      genus: 'Bandoproductus',
      group: 'Brachiopode',
      text: 'Coquillage d’eau froide, connu en Australie mais aussi en Thaïlande, en Malaisie et en Chine. Un indice que ces terres étaient encore proches du Gondwana glacé.',
      source: 'Jin & Sun 1981',
    },
    {
      genus: 'Polythecalis',
      group: 'Corail',
      text: 'Corail colonial aux loges serrées, fréquent dans les calcaires de Chine du Sud. Il vivait dans des mers chaudes et claires.',
      source: 'Yabe & Hayasaka 1916 ; Huang 1932',
    },
    {
      genus: 'Gangamopteris',
      kind: 'plant',
      group: 'Glossoptéridale',
      text: 'Feuille proche de Glossopteris, mais sans nervure centrale. C’est l’une des premières plantes à s’installer après le retrait des glaces.',
      source: 'McCoy 1875 ; McLoughlin 2011',
    },
    {
      genus: 'Walchia',
      kind: 'plant',
      group: 'Conifère',
      text: 'L’un des premiers conifères, aux rameaux plats couverts de petites aiguilles. Il poussait dans des milieux plus secs que les marais à charbon.',
      source: 'Sternberg 1825 ; DiMichele 2014',
    },
    {
      genus: 'Rufloria',
      kind: 'plant',
      group: 'Cordaïtale',
      text: 'Longue feuille en lanière, très commune dans le nord de l’Eurasie et propre à cette région. Ses arbres formaient les forêts de l’Angara.',
      source: 'Meyen 1963 ; Naugolnykh 2014',
    },
    {
      genus: 'Lobatannularia',
      kind: 'plant',
      group: 'Prêle géante',
      text: 'Ses feuilles en couronne sont rabattues d’un seul côté. Cette prêle est typique de la flore de Cathaysia, celle des îles chinoises.',
      source: 'Kawasaki 1927',
    },
    {
      genus: 'Lepidodendron',
      kind: 'plant',
      group: 'Lycopside arborescent',
      size: 'plus de 30 m de haut',
      text: 'L’arbre des marais du Carbonifère a presque disparu d’Europe et d’Amérique. En Chine du Nord, il prospère encore au Permien.',
      source: 'Hilton & Cleal 2007 ; Wang et al. 2012',
    },
  ],
}
