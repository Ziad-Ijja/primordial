import { useRef } from 'react'
import { RELIEF_EXAGGERATION } from '../globe/geo'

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
    what: 'Position ancienne des sites et des continents',
    ref: 'GPlates Web Service, modèle de plaques PALEOMAP',
    url: 'https://gws.gplates.org',
  },
]

export function Sources() {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="mt-4 min-h-8 underline decoration-line underline-offset-4 hover:decoration-current"
      >
        Sources et limites
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="sources-title"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        onKeyDown={(e) => e.key === 'Escape' && dialog.current?.close()}
        className="scroll-quiet m-auto max-h-[85svh] w-[min(42rem,calc(100%-2rem))] overflow-y-auto rounded-md bg-[#14171b] text-bone"
      >
        <div className="p-6 sm:p-8">
          <h2 id="sources-title" className="font-serif text-2xl">
            Sources et limites
          </h2>
          <ul className="mt-5">
            {DATA.map((d) => (
              <li key={d.what} className="border-t border-line py-2.5">
                {d.what}
                <a
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-ash underline decoration-line underline-offset-4 hover:text-white"
                >
                  {d.ref}
                </a>
              </li>
            ))}
          </ul>
          <h3 className="mt-5 font-serif text-lg">Ce qui est interprété</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ash marker:text-line">
            <li>
              Le relief est exagéré {RELIEF_EXAGGERATION} fois, sinon il serait invisible à cette échelle.
            </li>
            <li>
              Le couvert végétal est calculé à partir de la température et de la pluie (modèle de Miami, Lieth
              1975). Ce modèle est calibré sur des plantes actuelles.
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
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="mt-6 rounded bg-bone px-4 py-2 font-medium text-black hover:bg-white"
          >
            Fermer
          </button>
        </div>
      </dialog>
    </>
  )
}
