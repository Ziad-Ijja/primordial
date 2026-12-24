"""Step 1 - turn the raw datasets into atlas-layout maps: build/<era>/maps.npz, read by surface.py.

What is data and what is not:
  * relief, coastlines      PaleoDEM (Scotese & Wright 2018), 0.1 deg, without its 40 m rounding (relief.py)
  * temperature, rain, SST  HadCM3L `scotese_08` (Judd et al. 2024 / Valdes et al. 2021),
                            downscaled with a 6.5 K/km lapse rate
  * plant cover             net primary productivity from the Miami model (Lieth 1975)
  * land ice                extent mapped in the PALEOMAP PaleoAtlas (Scotese 2016), which rests
                            on tillites and other glacial deposits rather than on the simulation
  * fine relief             procedural erosion along the slopes of the DEM (relief.py)
"""
import json

import numpy as np
from scipy.ndimage import gaussian_filter

import cubesphere as cs
import relief
import sources
from noise import fbm
from relief import smoothstep

LAPSE = 6.5e-3


def miami_npp(t_mean, rain):
    """Lieth (1975) net primary productivity, g dry matter / m2 / yr."""
    return 3000 * np.minimum(1 / (1 + np.exp(1.315 - 0.119 * t_mean)), 1 - np.exp(-0.000664 * rain))


def build(era, cfg, src, out):
    size, gutter = cfg["atlas"]["face"], cfg["atlas"]["gutter"]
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
    names = ("height", "base", "cut", "veg", "rain", "temp", "ice", "seaice")
    maps = {k: np.empty((2 * size, 3 * size), np.float32) for k in names}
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
        for k, a in dict(base=h, cut=cut, height=height, veg=veg, rain=rain, temp=t_mean, ice=ice, seaice=seaice).items():
            maps[k][f // 3 * size : (f // 3 + 1) * size, f % 3 * size : (f % 3 + 1) * size] = a

    np.savez(src / "maps.npz", **{k: a if k in ("height", "base") else a.astype(np.float16) for k, a in maps.items()})

    lon, lat = np.meshgrid(np.linspace(-180, 180, 721), np.linspace(90, -90, 361))
    g = sources.sample(z, lon, lat)
    ice_g = sources.sample(ice_map, lon, lat)
    stats = {
        "landPercent": round(100 * sources.area_mean((g > 0).astype(float)), 1),
        "landIcePercent": round(100 * sources.area_mean(((g > 0) & (ice_g > 0.5)).astype(float)), 1),
        "gmstC": round(sources.area_mean(tas.mean(0)), 1),
        "orientation": sources.check_orientation(era["demMa"], era["climateSlice"]),
    }
    (src / "stats.json").write_text(json.dumps(stats, indent=2))
