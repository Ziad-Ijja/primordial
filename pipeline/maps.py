"""Step 2 - turn the raw datasets into atlas-layout maps for Blender and the web app.

usage: maps.py <era id>

What is data and what is not:
  * relief, coastlines      PaleoDEM (Scotese & Wright 2018), 0.1 deg, without its 40 m rounding (relief.py)
  * temperature, rain, SST  HadCM3L `scotese_08` (Judd et al. 2024 / Valdes et al. 2021),
                            downscaled with a 6.5 K/km lapse rate
  * plant cover             net primary productivity from the Miami model (Lieth 1975)
  * land ice                extent mapped in the PALEOMAP PaleoAtlas (Scotese 2016), which rests
                            on tillites and other glacial deposits rather than on the simulation
  * fine relief             procedural erosion along the slopes of the DEM (relief.py)
  * clouds                  one invented day of a simplified simulated atmosphere (weather.py, clouds.py);
                            only their mean density follows the published rainfall
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

import clouds
import cubesphere as cs
import relief
import sources
import weather
from noise import fbm
from relief import smoothstep

HERE = pathlib.Path(__file__).parent
CFG = json.loads((HERE / "eras.json").read_text())
LAPSE = 6.5e-3


def miami_npp(t_mean, rain):
    """Lieth (1975) net primary productivity, g dry matter / m2 / yr."""
    return 3000 * np.minimum(1 / (1 + np.exp(1.315 - 0.119 * t_mean)), 1 - np.exp(-0.000664 * rain))


def save_gray(path, a):
    Image.fromarray(np.clip(a[::-1] * 255 + 0.5, 0, 255).astype(np.uint8)).save(path)


def encode_height(h):
    """Logarithmic altitude code in 0-1, decoded in materials.ts. Sea level is grey 225.

    Steps are 1 m at the shore and 80 m at 3.5 km depth. Nothing above 45 m is kept: the app only uses
    this map to place water, the mesh carries the mountains.
    """
    return (225 + 225 * np.sign(h) * np.log1p(np.abs(h) / 50) / np.log(131)) / 255


def main(era_id):
    era = next(e for e in CFG["eras"] if e["id"] == era_id)
    size, gutter = CFG["atlas"]["face"], CFG["atlas"]["gutter"]
    out = HERE / "build" / era_id
    out.mkdir(parents=True, exist_ok=True)
    seed = era["demMa"]

    z = relief.continuous(sources.dem(era["demMa"]))
    # Elevation as the 2.5 x 3.75 deg climate model saw it, for the lapse-rate correction.
    z_model = gaussian_filter(np.maximum(z, 0), (12, 18), mode=("nearest", "wrap"))
    tas, pr, tos = (sources.climate(era["climateSlice"], v) for v in ("tas", "pr", "tos"))
    sst = tos.mean(0)
    known = ~np.isnan(sst)
    blur = lambda a: gaussian_filter(a, 1.0, mode=("nearest", "wrap"))
    sst = np.where(known, sst, blur(np.where(known, sst, 0)) / np.maximum(blur(known.astype(float)), 1e-3))

    ice_map = sources.atlas_ice(era["demMa"])
    # Written straight to disk, face by face: together the nine maps weigh 900 MB.
    maps = {k: np.lib.format.open_memmap(out / f"{k}.npy", "w+", np.float32, (2 * size, 3 * size))
            for k in ("height", "veg", "rain", "temp", "ice", "seaice", "cavity", "base", "cut")}
    for f in range(6):
        d = cs.cell_directions(f, size, gutter)
        lon, lat = cs.lonlat(d)
        p = d.reshape(-1, 3)
        at = lambda g, **k: sources.sample(g, lon, lat, **k)
        n = lambda *a, **k: fbm(p, *a, **k).reshape(size, size)

        land = relief.build(z, d, seed)
        h, height, cut = land["base"], land["height"], land["cut"]
        lapse = LAPSE * (np.maximum(h, 0) - at(z_model))
        t_mean = at(tas.mean(0)) - lapse
        t_warm = at(tas.max(0)) - lapse
        rain = np.maximum(at(gaussian_filter(pr.mean(0), 0.6, mode=("nearest", "wrap"))), 0)

        # Class boundaries follow the climate fields; the noise only roughens their edge.
        # They run on a little under the shallows, so that no rim of bare sand shows along the coast.
        edge = n(24, 8, seed + 50, gain=0.62)
        shore = smoothstep(-120, -40, h)
        ice = smoothstep(0.42, 0.58, at(ice_map) + edge * 0.16) * shore
        seaice = smoothstep(-1.42, -1.54, at(sst) + edge * 0.22) * (h <= 0)
        npp = miami_npp(t_mean, rain) * (t_warm > 5)
        veg = smoothstep(350, 1700, npp * (1 + 0.55 * edge - 0.16 * cut)) * (1 - ice) * shore
        if not era["landPlants"]:
            veg *= 0
        bump = np.maximum(height, -300)
        fine, broad = (bump - gaussian_filter(bump, k, mode="nearest") for k in (4, 14))
        cavity = 1 + np.clip(fine / 700, -0.22, 0.16) + np.clip(broad / 1500, -0.22, 0.12)
        for k, a in dict(base=h, cut=cut, cavity=cavity, height=height, veg=veg, rain=rain, temp=t_mean, ice=ice, seaice=seaice).items():
            maps[k][f // 3 * size : (f // 3 + 1) * size, f % 3 * size : (f % 3 + 1) * size] = a

    for m in maps.values():
        m.flush()
    save_gray(out / "height.png", encode_height(maps["height"]))
    save_gray(out / "ice.png", np.maximum(maps["ice"], maps["seaice"])[1::2, 1::2])
    del maps

    rain_mean = pr.mean(0)
    day = weather.simulate(lambda lon, lat: sources.sample(rain_mean, lon, lat), seed)
    cells = [clouds.density(day, rain_mean, cs.cell_directions(f, size, gutter).reshape(-1, 3), seed).reshape(size, size)
             for f in range(6)]
    save_gray(out / "clouds.png", cs.to_atlas(cells))

    lon, lat = np.meshgrid(np.linspace(-180, 180, 721), np.linspace(90, -90, 361))
    g = sources.sample(z, lon, lat)
    ice_g = sources.sample(ice_map, lon, lat)
    stats = {
        "landPercent": round(100 * sources.area_mean((g > 0).astype(float)), 1),
        "landIcePercent": round(100 * sources.area_mean(((g > 0) & (ice_g > 0.5)).astype(float)), 1),
        "gmstC": round(sources.area_mean(tas.mean(0)), 1),
        "orientation": sources.check_orientation(era["demMa"], era["climateSlice"]),
    }
    (out / "stats.json").write_text(json.dumps(stats, indent=2))
    print(era_id, stats)


if __name__ == "__main__":
    main(sys.argv[1])
