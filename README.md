# Primordial

Three lost Earths you can turn in your hand: the Cambrian (510 Ma), the Carboniferous (310 Ma) and the Permian (290 Ma). Each globe is a real 3D model built in Blender from published elevation and climate data. Fossil sites are shown where they stood at the time.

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
- Blender 5 (Cycles), Python with uv, and glTF-Transform for the Earth pipeline

## Rebuild the Earths

The finished models are in `public/earth/`. You only need this to change them. It requires Blender 5.x, [uv](https://docs.astral.sh/uv/) and Node.

```bash
npm run earth                                   # all three
npm run earth -- permian                        # one era
npm run earth -- --force                        # redo every step, even if nothing changed
BLENDER=/path/to/blender npm run earth          # Blender installed elsewhere (bash)
$env:BLENDER="C:/path/to/blender.exe"; npm run earth   # same, in PowerShell
```

A step is skipped when its code and its inputs have not changed since it last succeeded.

| Step | File | Result |
|---|---|---|
| 1 | `fetch.py` | Downloads only the time slices used, from Zenodo and GitHub |
| 2 | `maps.py` | Eroded relief (`relief.py`), plant cover, ice, and clouds from a simulated day of weather (`weather.py`, `clouds.py`), laid out on a cube-sphere atlas |
| 3 | `blender_earth.py` | 6.3 M-quad sculpt, node material, baked 393 k-vertex web mesh, `earth.blend` |
| 4 | `science.py` | Fossils, continent positions and atmosphere in `src/data/generated/` |
| 5 | `optimize.mjs` | Meshopt GLB and WebP textures in `public/earth/` |

To change the look by hand, open `pipeline/build/<era>/earth.blend` and edit the "Paleo surface" material.

## Data

| What | Source |
|---|---|
| Relief, coastlines, sea floor | Scotese & Wright 2018, PALEOMAP PaleoDEMs, 0.1°, [CC BY 4.0](https://doi.org/10.5281/zenodo.5460860) |
| Land ice | Scotese 2016, PALEOMAP PaleoAtlas (same record) |
| Temperature, rainfall, sea ice | HadCM3L `scotese_08`: Judd et al. 2024, Valdes et al. 2021, [CC BY 4.0](https://doi.org/10.5281/zenodo.8237751) |
| Oxygen | [GEOCARBSULFOR](https://github.com/Alexjkrause/GEOCARBSULFOR): Krause et al. 2018, Mills et al. 2023 |
| CO₂ | GEOCARB III: Berner & Kothavala 2001 |
| Fossil occurrences | [Paleobiology Database](https://paleobiodb.org) |
| Ancient positions | [GPlates Web Service](https://gws.gplates.org), PALEOMAP plate model |

### What is interpretation

- Relief is exaggerated 50 times.
- Plant cover comes from the Miami productivity model (Lieth 1975), which is calibrated on modern plants. The Cambrian has none.
- Surface colours are rendering choices.
- Ridges, valleys and small bays are procedural. The PaleoDEM is rounded to 40 m, which turns coasts into staircases; smoothing it can shift a coast by about one grid cell (11 km).
- Clouds show one invented day. They come from a simplified simulation of winds and humidity; only their mean density follows the published rainfall.
- The PaleoDEMs have a mismatch at 180° and at the poles; it is smoothed over 3° along the meridian and within 9° of the poles.
