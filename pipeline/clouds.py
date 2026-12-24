"""Step 2 - clouds -> public/earth/<era>/clouds.webp, from the simulated day in weather.py.

Humidity is followed back along the winds, which keeps fronts as sharp as the texture allows. Cloud
texture is noise carried by the same winds for a few hours, so that it is drawn out along the flow without
being smeared. Three families: sheets along fronts and around lows, tropical clusters where the simulated
rain falls, and fields of small cumulus over the rest.
"""
import numpy as np
from PIL import Image

import cubesphere as cs
import noise
import sources
import weather
import winds


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def density(w, rain, p, seed):
    """Optical thickness of the clouds, 0-1, above the unit vectors p (n, 3). rain: annual mean, mm/yr."""
    p = p.astype(np.float32)
    lat = w["lat"]
    unit = lambda a: (a / np.linalg.norm(a, axis=-1, keepdims=True)).astype(np.float32)
    read = lambda name, at: winds.read(w[name].astype(np.float32), at, lat)
    every = 2  # half the time steps are enough to follow the air
    dt = w["dt"] * every
    days = np.stack(w["winds"][::-1][::every][::-1])
    hours = lambda h: days[-int(h * 3600 / (dt * 6.371e6)) :]

    # Turbulence below the resolution of the simulation frays the edges of the bands.
    fray = noise.vector_fbm(p, 6, 6, seed + 200, gain=0.6)
    at = unit(p + 0.075 * fray)
    origin = winds.trace_back(at, hours(40), lat, dt)
    carried = read("humidity", origin) * read("qs", origin) / read("qs", at)
    rh = 0.6 * np.minimum(carried, 1.15) + 0.4 * read("final", at)
    lonp, latp = cs.lonlat(p)
    south = np.where(latp < 0, -1, 1) * smoothstep(12, 28, np.abs(latp))
    low = np.clip(read("zeta", at) * 1e4 * south, -1, 1.2)
    wet = np.clip(sources.sample(rain, *cs.lonlat(at)) / 1900, 0, 1.2)
    tropics = 1 - smoothstep(14, 30, np.abs(latp))

    drawn = winds.trace_back(p, hours(20), lat, dt)
    puffy = unit(p + 0.010 * noise.vector_fbm(p, 24, 3, seed + 230))
    a = noise.fbm(drawn + 0.05 * fray, 7, 7, seed + 300, gain=0.66) * 2.1  # sheets and streaks
    b = noise.fbm(puffy, 30, 5, seed + 330, gain=0.70) * 2.0  # lumps
    clump = noise.fbm(p + 0.07 * fray, 8, 5, seed + 360, gain=0.62) * 2.1

    # Sheets: fronts and lows. Humidity sets where they are, texture sets how thick they are.
    sheet = smoothstep(0.64, 1.08, rh + 0.15 * low) * (1 - 0.65 * tropics)
    body = sheet * 1.55 - 0.62 + 0.80 * a + 0.34 * b
    fronts = smoothstep(-0.08, 0.72, body) * (0.42 + 0.58 * smoothstep(0.1, 1.05, body + 0.25 * b))
    veil = smoothstep(0.0, 1.3, sheet * 1.3 + 0.8 * a - 0.15) * 0.26
    # Deep convection of the tropical rain belt: separate clusters, bright core and ragged rim.
    storm = np.minimum(wet, 1) * 0.95 - 0.78 + 0.95 * clump + 0.50 * b + 0.25 * (rh - 0.75)
    cluster = smoothstep(0.0, 0.75, storm) * (0.45 + 0.55 * smoothstep(0.2, 1.0, storm + 0.2 * b)) * tropics
    anvil = smoothstep(-0.35, 0.8, storm + 0.4 * a) * 0.30 * tropics
    # Fair-weather cumulus: flecks gathered in fields, absent from the driest air.
    fields = smoothstep(0.05, 0.85, noise.fbm(drawn, 10, 5, seed + 395) * 2.0 + (rh - 0.60) * 1.2)
    flecks = noise.fbm(puffy, 95, 3, seed + 390, gain=0.72) * 2.0
    cumulus = smoothstep(0.30, 1.15, flecks + 0.55 * fields) * fields * 0.75

    keep = (1 - 0.97 * fronts) * (1 - veil) * (1 - 0.97 * cluster) * (1 - anvil) * (1 - cumulus)
    return 1 - keep


def build(era, cfg, src, out):
    size, gutter, seed = cfg["atlas"]["face"], cfg["atlas"]["gutter"], era["demMa"]
    rain = sources.climate(era["climateSlice"], "pr").mean(0)
    day = weather.simulate(lambda lon, lat: sources.sample(rain, lon, lat), seed)
    cells = [density(day, rain, cs.cell_directions(f, size, gutter).reshape(-1, 3), seed).reshape(size, size)
             for f in range(6)]
    grey = np.clip(cs.to_atlas(cells)[::-1] * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(grey).save(out / "clouds.webp", quality=80, method=4)
