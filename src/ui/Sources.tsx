import { useRef } from 'react'
import { RELIEF_EXAGGERATION } from '../globe/exaggeration'
import { CREDITS, licenceName } from './figures'

const DATA = [
  {
    what: 'Relief, côtes et fonds marins',
    ref: 'Scotese & Wright 2018, PALEOMAP PaleoDEMs, grille de 0,1°, CC BY 4.0',
    url: 'https://doi.org/10.5281/zenodo.5460860',
  },
  {
    what: 'Étendue des glaces continentales',
    ref: 'Scotese 2016, PALEOMAP PaleoAtlas',
    url: 'https://doi.org/10.5281/zenodo.5460860',
  },
  {
    what: 'Température, pluie et banquise',
    ref: 'Simulations HadCM3L « scotese_08 », Judd et al. 2024 et Valdes et al. 2021, CC BY 4.0',
    url: 'https://doi.org/10.5281/zenodo.8237751',
  },
  {
    what: 'Oxygène',
    ref: 'GEOCARBSULFOR, version Monte-Carlo, Krause et al. 2018 et Mills et al. 2023 (16e à 84e centile)',
    url: 'https://github.com/Alexjkrause/GEOCARBSULFOR',
  },
  {
    what: 'CO₂',
    ref: 'GEOCARB III, Berner & Kothavala 2001',
    url: 'https://www.ncei.noaa.gov/pub/data/paleo/climate_forcing/trace_gases/phanerozoic_co2.txt',
  },
  { what: 'Sites fossiles', ref: 'Paleobiology Database, décembre 2026', url: 'https://paleobiodb.org' },
  {
    what: 'Contour des continents, position ancienne des sites et des côtes',
    ref: 'Scotese 2016, modèle de plaques PALEOMAP, lu avec pyGPlates',
    url: 'https://doi.org/10.5281/zenodo.10596610',
  },
  {
    what: 'Pays actuels',
    ref: 'Natural Earth, 1:50 000 000, domaine public',
    url: 'https://www.naturalearthdata.com',
  },
  {
    what: 'Couleurs des périodes',
    ref: 'Charte chronostratigraphique internationale, Commission internationale de stratigraphie',
    url: 'https://stratigraphy.org/chart',
  },
]

const DRAWINGS = Object.entries(CREDITS).filter(([, c]) => c.page)

export function Sources() {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="link mt-3 min-h-9 font-semibold"
      >
        Sources et limites
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="sources-title"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        onKeyDown={(e) => e.key === 'Escape' && dialog.current?.close()}
        className="sheet m-auto max-h-[85svh] w-[min(42rem,calc(100%-2rem))] overflow-y-auto bg-stage text-ink"
      >
        <div className="p-6 sm:p-8">
          <h2 id="sources-title">Sources et limites</h2>
          <ul className="mt-5">
            {DATA.map((d) => (
              <li key={d.what} className="border-t border-rule py-2.5">
                {d.what}
                <a href={d.url} target="_blank" rel="noreferrer" className="link block text-soft">
                  {d.ref}
                </a>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 text-lg font-bold">Ce qui est interprété</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 ">
            <li>
              Le relief est exagéré {RELIEF_EXAGGERATION} fois, sinon il serait invisible à cette échelle.
            </li>
            <li>
              Le couvert végétal est calculé à partir de la température et de la pluie (modèle de Miami, Lieth
              1975). Ce modèle est calibré sur des plantes actuelles.
            </li>
            <li>
              Chaque point du globe est rattaché à la plaque la plus proche. Les limites entre continents
              soudés suivent les plaques du modèle : elles sont approximatives, comme les surfaces et les
              pourcentages par pays.
            </li>
            <li>
              Les températures et les pluies d’un continent viennent d’une simulation dont les mailles font
              2,5° sur 3,75°. La température est corrigée de l’altitude.
            </li>
            <li>
              Les listes de fossiles comptent ce qui a été publié et saisi. Elles ne mesurent pas l’abondance
              réelle des espèces.
            </li>
            <li>Les couleurs des sols, de la végétation et de l’eau sont des choix de rendu.</li>
            <li>
              Le détail fin du relief (crêtes, vallées, petites baies) est généré. La grille d’origine,
              arrondie à 40 m d’altitude, est lissée : une côte peut s’écarter d’environ une maille, soit 11
              km.
            </li>
            <li>
              Les nuages montrent une journée inventée, tirée d’une simulation simplifiée des vents. Seule
              leur densité moyenne suit la pluie des simulations publiées.
            </li>
            <li>
              Les simulations climatiques et GEOCARB III n’utilisent pas les mêmes teneurs en CO₂. L’écart
              entre modèles est grand pour ces époques.
            </li>
            <li>
              Les données d’altitude ont un raccord imparfait à 180° et aux pôles, lissé sur 3° le long du
              méridien et jusqu’à 9° des pôles.
            </li>
          </ul>
          <h3 className="mt-6 text-lg font-bold">Silhouettes</h3>
          <p className="mt-1">
            Dessins libres du projet PhyloPic, recolorés. Les feuilles de Glossopteris, Gangamopteris et
            Rufloria et le rameau de Walchia sont des schémas faits pour ce site. Un genre sans image fiable
            n’en a pas.
          </p>
          <ul className="mt-2 text-sm sm:columns-2">
            {DRAWINGS.map(([genus, c]) => (
              <li key={genus} className="break-inside-avoid py-0.5">
                <i>{genus}</i> :{' '}
                <a href={c.page ?? ''} target="_blank" rel="noreferrer" className="link">
                  {c.author ?? 'auteur non précisé'}, {licenceName(c.licence ?? '')}
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="mt-6 bg-ink px-5 py-2.5 font-semibold text-stage"
          >
            Fermer
          </button>
        </div>
      </dialog>
    </>
  )
}
