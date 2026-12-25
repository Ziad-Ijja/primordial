# Primordial

Three lost Earths you can turn in your hand: the Cambrian (510 Ma), the Carboniferous (310 Ma) and the Permian (290 Ma). Each globe is a relief model computed from published elevation and climate data. Point at a continent to outline it, click it to read about it: its size, latitudes and climate, the countries it has become, and the animals and plants found there. Fossil sites are shown where they stood at the time.

The interface is in French.

## Run it

```bash
npm install
npm run dev      # development server
npm run build    # type-check and production build
npm test         # data and geometry tests
npm run check    # types and lint
```

The browser needs WebGPU or WebGL 2. Add `?webgl` to the address to force WebGL 2.

## Stack

- three.js `WebGPURenderer` with TSL shaders, through React Three Fiber
- React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, Biome, Vitest
- Python with uv (NumPy, Numba) for the Earth pipeline

## Interface

The page is ivory, with the catalogue on the left and the time scale at the bottom. The globe sits on black. Colours and typefaces are the tokens at the top of `src/index.css`.

The catalogue (`src/ui/catalogue/`) follows the navigation: time, place, organism. Each level is a function that returns a `View` (`view.ts`): a title, a summary and chapters. To add content, add a chapter; to add a level, add a view. The arrow at the top goes back to the previous record, with its chapter and position. `Remark` labels what is simulated, uncertain or debated, so that it is not read as an established fact.

Texts are plain strings: `words.ts` finds the continents, the genera and the words of the glossary (`src/data/glossary.ts`) in them and links the first mention of each. Continents and genera lead to their record, the other words to a short notice with reference links. To add a word, add an entry to the glossary.

## Rebuild the Earths

The finished files are in `public/earth/`. You only need this to change them. It requires [uv](https://docs.astral.sh/uv/).

```bash
npm run earth                  # only what changed
npm run earth -- permian       # one era
npm run earth -- --force       # everything again
```

A step is skipped when its code and its inputs have not changed since it last succeeded.

| To change | Edit | Time, 3 eras |
|---|---|---|
| Colours of the ground, plants, sea floor | `surface.py` | 20 s (7 s for one era) |
| Clouds | `clouds.py`, `weather.py` | 1 min |
| Shape of the relief, plant cover, ice | `relief.py`, `maps.py` | 1 min 15 s |
| Outlines and figures of the continents | `plates.py`, `regions.py` | 45 s |
| Fossils per continent | `science.py` | 10 s |
| Relief exaggeration, water, light, atmosphere | `src/globe/exaggeration.ts`, `src/globe/materials.ts` | nothing to rebuild |

The first run does everything, in about 3 min 30 s plus the downloads. Texture size is `atlas.face` in `eras.json`.

Pictures and reference links of the genera are fetched separately, only when a genus is added:

```bash
uv run --project pipeline python pipeline/pictures.py      # photographs, reconstructions and artists' views, listed in CHOICES
uv run --project pipeline python pipeline/references.py    # Paleobiology Database and Wikipedia pages
uv run --project pipeline python pipeline/leaves.py        # diagrams of two leaves that have no free picture
```

## Data

| What | Source |
|---|---|
| Relief, coastlines, sea floor | Scotese & Wright 2018, PALEOMAP PaleoDEMs, 0.1°, [CC BY 4.0](https://doi.org/10.5281/zenodo.5460860) |
| Land ice | Scotese 2016, PALEOMAP PaleoAtlas (same record) |
| Temperature, rainfall, sea ice | HadCM3L `scotese_08`: Judd et al. 2024, Valdes et al. 2021, [CC BY 4.0](https://doi.org/10.5281/zenodo.8237751) |
| Oxygen | [GEOCARBSULFOR](https://github.com/Alexjkrause/GEOCARBSULFOR): Krause et al. 2018, Mills et al. 2023 |
| CO₂ | GEOCARB III: Berner & Kothavala 2001 |
| Fossil occurrences | [Paleobiology Database](https://paleobiodb.org) |
| Outline of the continents, ancient positions | Scotese 2016, [PALEOMAP plate model](https://doi.org/10.5281/zenodo.10596610), read with pyGPlates |
| Today's countries | [Natural Earth](https://www.naturalearthdata.com), 1:50m, public domain |
| Pictures of the genera | [Wikimedia Commons](https://commons.wikimedia.org), free licences only; each author is credited next to the picture |
| Colours of the periods | [ICS chart](https://stratigraphy.org/chart) |

### What is interpretation

- Relief is exaggerated 50 times.
- Plant cover comes from the Miami productivity model (Lieth 1975), which is calibrated on modern plants. The Cambrian has none.
- Each place belongs to the continent of the nearest plate. Where two continents are joined the limit is that of the plate model, so areas and country percentages are approximate.
- Temperatures and rainfall of a continent are averages of a coarse climate simulation, corrected for altitude.
- Fossil counts tell what has been published and entered in the database, not how common a genus was.
- Surface colours are rendering choices.
- Reconstructions of animals and plants are their authors' interpretations. Each caption says whether the picture shows a fossil, a reconstruction or an artist's view, whose setting and behaviour are imagined.
- A genus without a free picture is shown by a close relative, named in the caption.
- Ridges, valleys and small bays are procedural. The PaleoDEM is rounded to 40 m, which turns coasts into staircases; smoothing it can shift a coast by about one grid cell (11 km).
- Clouds show one invented day. They come from a simplified simulation of winds and humidity; only their mean density follows the published rainfall.
- The PaleoDEMs have a mismatch at 180° and at the poles; it is smoothed over 3° along the meridian and within 9° of the poles.
