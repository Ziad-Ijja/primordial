"""Step 2 - turn the raw datasets into atlas-layout maps for Blender and the web app.

usage: maps.py <era id>

What is data and what is not:
  * relief, coastlines      PaleoDEM (Scotese & Wright 2018), 0.1 deg
  * temperature, rain, SST  HadCM3L `scotese_08` (Judd et al. 2024 / Valdes et al. 2021),
                            downscaled with a 6.5 K/km lapse rate
  * plant cover             net primary productivity from the Miami model (Lieth 1975)
  * land ice                extent mapped in the PALEOMAP PaleoAtlas (Scotese 2016), which rests
                            on tillites and other glacial deposits rather than on the simulation
  * fine relief texture     procedural, fades to zero at the coastline (never moves it)
  * cloud shapes            procedural; only their density follows the simulated rainfall
"""
import json
import pathlib
import sys

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter

import cubesphere as cs
import sources

HERE = pathlib.Path(__file__).parent
CFG = json.loads((HERE / "eras.json").read_text())
LAPSE = 6.5e-3


@njit(fastmath=True, cache=True)
def _grad(ix, iy, iz, x, y, z, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 1440662683 + seed * 982451653) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = (h ^ (h >> 16)) & 15
    u = x if h < 8 else y
    v = y if h < 4 else (x if h == 12 or h == 14 else z)
    return (u if h & 1 == 0 else -u) + (v if h & 2 == 0 else -v)


@njit(fastmath=True, cache=True)
def _noise(x, y, z, seed):
    ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    x, y, z = x - ix, y - iy, z - iz
    u = x * x * x * (x * (x * 6 - 15) + 10)
    v = y * y * y * (y * (y * 6 - 15) + 10)
    w = z * z * z * (z * (z * 6 - 15) + 10)
    r = 0.0
    for i in range(2):
        for j in range(2):
            for k in range(2):
                g = _grad(ix + i, iy + j, iz + k, x - i, y - j, z - k, seed)
                r += g * (u if i else 1 - u) * (v if j else 1 - v) * (w if k else 1 - w)
    return r


@njit(parallel=True, fastmath=True, cache=True)
def fbm(p, freq, octaves, seed, ridged=False, gain=0.5):
    """Fractal noise on an (n, 3) array of points, roughly in [-1, 1]."""
    out = np.empty(p.shape[0], np.float32)
    for i in prange(p.shape[0]):
        x, y, z = p[i, 0] * freq, p[i, 1] * freq, p[i, 2] * freq
        a, s, n, prev = 1.0, 0.0, 0.0, 1.0
        for o in range(octaves):
            v = _noise(x, y, z, seed + o)
            if ridged:
                v = (1 - abs(v) * 1.6) ** 2 * prev
                prev = min(max(v, 0.0), 1.0)
                v = v * 2 - 1
            s += a * v
            n += a
            a *= gain
            x, y, z = x * 2.03, y * 2.03, z * 2.03
        out[i] = s / n
    return out


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mountains(p, seed):
    """Eroded-looking relief: ridges at several scales, bent by a multi-scale warp, roughly in [-1, 1]."""
    w = np.stack([fbm(p, 18, 6, seed + 70 + 10 * i, gain=0.62) for i in range(3)], -1)
    q = p + w * 0.045
    coarse = fbm(q, 38, 4, seed + 1, ridged=True, gain=0.55)
    fine = fbm(q, 120, 6, seed + 2, ridged=True, gain=0.62)
    body = fbm(q, 22, 9, seed + 3, gain=0.6)
    return 0.35 * coarse + 0.45 * fine + 1.1 * body


def miami_npp(t_mean, rain):
    """Lieth (1975) net primary productivity, g dry matter / m2 / yr."""
    return 3000 * np.minimum(1 / (1 + np.exp(1.315 - 0.119 * t_mean)), 1 - np.exp(-0.000664 * rain))


def save_gray(path, a):
    Image.fromarray(np.clip(a[::-1] * 255 + 0.5, 0, 255).astype(np.uint8)).save(path)


def main(era_id):
    era = next(e for e in CFG["eras"] if e["id"] == era_id)
    size, gutter = CFG["atlas"]["face"], CFG["atlas"]["gutter"]
    out = HERE / "build" / era_id
    out.mkdir(parents=True, exist_ok=True)
    seed = era["demMa"]

    z = sources.dem(era["demMa"])
    # The DEM stores integers with 40 m contour steps; remove the terraces, keep the coast.
    soft = gaussian_filter(z, 2.5, mode=("nearest", "wrap"))
    z = z + (soft - z) * smoothstep(2, 60, np.abs(z)) * (np.sign(soft) == np.sign(z))
    # Elevation as the 2.5 x 3.75 deg climate model saw it, for the lapse-rate correction.
    z_model = gaussian_filter(np.maximum(z, 0), (12, 18), mode=("nearest", "wrap"))
    tas, pr, tos = (sources.climate(era["climateSlice"], v) for v in ("tas", "pr", "tos"))
    sst = tos.mean(0)
    known = ~np.isnan(sst)
    blur = lambda a: gaussian_filter(a, 1.0, mode=("nearest", "wrap"))
    sst = np.where(known, sst, blur(np.where(known, sst, 0)) / np.maximum(blur(known.astype(float)), 1e-3))

    ice_map = sources.atlas_ice(era["demMa"])
    # Written straight to disk, face by face: together the eight maps weigh 800 MB.
    maps = {k: np.lib.format.open_memmap(out / f"{k}.npy", "w+", np.float32, (2 * size, 3 * size))
            for k in ("height", "veg", "rain", "temp", "ice", "seaice", "cavity", "base")}
    for f in range(6):
        d = cs.cell_directions(f, size, gutter)
        lon, lat = cs.lonlat(d)
        p = d.reshape(-1, 3)
        at = lambda g, **k: sources.sample(g, lon, lat, **k)
        n = lambda *a, **k: fbm(p, *a, **k).reshape(size, size)

        h = at(z, order=1)
        lapse = LAPSE * (np.maximum(h, 0) - at(z_model))
        t_mean = at(tas.mean(0)) - lapse
        t_warm = at(tas.max(0)) - lapse
        rain = np.maximum(at(gaussian_filter(pr.mean(0), 0.6, mode=("nearest", "wrap"))), 0)

        # Sub-grid texture. Amplitude scales with elevation and is zero at sea level.
        up, down = np.maximum(h, 0), np.maximum(-h, 0)
        detail = mountains(p, seed).reshape(size, size) * 0.34 * up * smoothstep(150, 1500, up)
        detail += n(60, 6, seed + 20) * 0.12 * np.minimum(up, 900)
        abyssal = n(40, 5, seed + 40) * 130 * smoothstep(1200, 3200, down)
        height = h + np.maximum(detail, -0.6 * up) + abyssal

        # Class boundaries follow the climate fields; the noise only roughens their edge.
        edge = n(30, 5, seed + 50)
        ice = smoothstep(0.42, 0.58, at(ice_map) + edge * 0.12) * (h > 0)
        seaice = smoothstep(-1.3, -1.65, at(sst) + edge * 0.15) * (h <= 0)
        npp = miami_npp(t_mean, rain) * (t_warm > 5)
        veg = smoothstep(350, 1700, npp * (1 + 0.25 * edge)) * (1 - ice) * (h > 0)
        if not era["landPlants"]:
            veg *= 0
        curv = height - gaussian_filter(height, 7, mode="nearest")
        cavity = 1 + np.clip(curv / 1400, -0.30, 0.14)
        for k, a in dict(base=h, cavity=cavity, height=height, veg=veg, rain=rain, temp=t_mean, ice=ice, seaice=seaice).items():
            maps[k][f // 3 * size : (f // 3 + 1) * size, f % 3 * size : (f % 3 + 1) * size] = a

    for m in maps.values():
        m.flush()
    # sqrt encoding: sub-metre steps at the shoreline, +-6 km range.
    enc = 0.5 + 0.5 * np.sign(maps["height"]) * np.sqrt(np.minimum(np.abs(maps["height"]) / 6000, 1))
    save_gray(out / "height.png", enc)
    save_gray(out / "ice.png", np.maximum(maps["ice"], maps["seaice"])[1::2, 1::2])
    del maps, enc

    # Clouds, 1024 px per face.
    cells, cs_size = [], size // 2
    rng = np.random.default_rng(seed)
    storms = []
    for _ in range(26):
        la = np.radians(rng.uniform(36, 66) * rng.choice([-1, 1]))
        lo = rng.uniform(-np.pi, np.pi)
        c = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])
        storms.append((c, np.sign(la), rng.uniform(0.10, 0.24), rng.uniform(1.6, 3.4)))
    rain_g = pr.mean(0)
    for f in range(6):
        d = cs.cell_directions(f, cs_size, gutter // 2)
        lon, lat = cs.lonlat(d)
        rain = sources.sample(rain_g, lon, lat)
        q = d.reshape(-1, 3).copy()
        for c, sgn, rad, turns in storms:  # rotate the noise domain around each cyclone
            ang = np.arccos(np.clip(q @ c, -1, 1))
            m = ang < rad * 2.5
            a = (-sgn * turns * np.exp(-((ang[m] / rad) ** 2) * 1.6))[:, None]
            v = q[m]
            q[m] = v * np.cos(a) + np.cross(c, v) * np.sin(a) + c * (v @ c)[:, None] * (1 - np.cos(a))
        w1 = np.stack([fbm(q, 2.2, 4, seed + 200 + 9 * i) for i in range(3)], -1)
        w2 = np.stack([fbm(q + 0.25 * w1, 7.0, 4, seed + 260 + 9 * i) for i in range(3)], -1)
        stretch = np.array([1.0, 1.0, 1.9])  # zonal winds draw clouds out along latitude
        base = fbm((q + 0.30 * w1 + 0.07 * w2) * stretch, 3.0, 9, seed + 300, gain=0.58)
        puffs = fbm(q + 0.03 * w2, 55, 5, seed + 330, gain=0.6)
        wet = 0.30 + 0.62 * smoothstep(50, 2100, rain).reshape(-1)
        v = base * 1.9 + puffs * 0.33 * smoothstep(-0.25, 0.25, base) + (wet - 0.70) * 0.85
        cells.append((smoothstep(-0.06, 0.62, v) ** 1.15).reshape(cs_size, cs_size))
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
