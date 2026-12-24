"""Step 3 - what the ground looks like -> public/earth/<era>/. Edit the colours here.

  albedo.webp   colour, from plants, climate, altitude and valleys (maps.py)
  slope.webp    direction and steepness of the ground, for lighting
  height.webp   sea floor and shoreline, where the app places the water
  ice.webp      land and sea ice
  relief.bin    altitude in metres (int16) of the vertices of the globe, in the order of `cubeSphere` in geo.ts

After a change: `npm run earth`. Only this step runs again; it takes a few seconds per era.
"""
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

import cubesphere as cs
from noise import fbm, lerp
from relief import smoothstep, tangent_gradient


def rgb(hexa):
    """'#rrggbb' to linear light."""
    c = np.array([int(hexa[i : i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(k, a, b):
    """a where k = 0, b where k = 1, as (n, 3) arrays. Colours may be given as '#rrggbb'."""
    k = k.ravel().astype(np.float32)
    a, b = (np.broadcast_to(rgb(c) if isinstance(c, str) else c, (k.size, 3)) for c in (a, b))
    return lerp(k, a, b)


def colours(p, m, seed):
    """Linear RGB of the ground at the unit vectors p. m: maps of the same cell (maps.py)."""
    n = lambda freq, octaves, gain, k: 0.5 + 0.5 * fbm(p, freq, octaves, seed + k, gain=gain).reshape(m["base"].shape)
    big, mid, small = n(3.2, 7, 0.58, 600), n(11, 6, 0.62, 610), n(38, 4, 0.68, 620)
    fine = n(150, 2, 0.7, 630)
    km, veg, temp, cut = m["base"] / 1000, m["veg"], m["temp"], m["cut"]
    wet = m["rain"] / 1000 + (mid - 0.5) * 0.9
    crest, valley = smoothstep(0.05, 0.75, cut), smoothstep(-0.05, -0.65, cut)

    # Bare ground. Dry: pale sand, ochre and rust provinces. Hot and wet: laterite. Cold: grey-brown.
    sand = mix(smoothstep(0.38, 0.60, big), "#cfae7d", "#b07a47")
    sand = mix(smoothstep(0.50, 0.68, mid) * 0.75, sand, "#8c5636")
    sand = mix(smoothstep(0.52, 0.72, small) * 0.55, sand, "#d9c39a")
    humid = mix(smoothstep(12, 24, temp), "#74685a", mix(smoothstep(0.4, 0.6, mid), "#7c4c33", "#94694a"))
    ground = mix(smoothstep(0.25, 1.35, wet), sand, humid)
    ground = mix(smoothstep(9, -5, temp), ground, mix(smoothstep(0.38, 0.62, mid), "#6d675e", "#8c8171"))
    # Water sorts the ground: bedrock on the crests, pale sediment on the valley floors.
    ground = mix(crest * 0.60, ground, mix(smoothstep(0.4, 0.6, mid), "#4f3f33", "#6a5344"))
    ground = mix(valley * 0.45, ground, "#d3bd95")
    ground = mix(smoothstep(1.0, 2.6, km) * 0.8, ground, mix(smoothstep(0.38, 0.62, small), "#544a42", "#8b7e71"))

    # Plant cover: open and tawny first, closed dark forest only at high productivity.
    forest = mix(smoothstep(0.34, 0.66, small), "#1b3016", "#30481f")
    forest = mix(smoothstep(0.50, 0.70, mid) * 0.55, forest, "#42562a")
    plants = mix(smoothstep(7.5, 22.5, temp), "#6d6946", "#86783f")
    plants = mix(smoothstep(0.18, 0.50, veg), plants, mix(smoothstep(0.38, 0.62, mid), "#4c5a2b", "#5e6434"))
    plants = mix(smoothstep(0.50, 0.88, veg), plants, forest)
    plants = mix(valley * 0.45, plants, "#20381a")  # denser along the valleys
    plants = mix(crest * 0.30, plants, "#6b6a42")
    plants = mix(smoothstep(1.1, 3.0, km) * 0.85, plants, mix(smoothstep(0.4, 0.6, small), "#4c4e33", "#6f6a54"))
    out = mix(smoothstep(0.03, 0.40, veg), ground, plants)

    # Sea floor, seen through shallow water or when the oceans are drained.
    floor = mix(smoothstep(-3.2, -0.15, km), "#4d5052", mix(smoothstep(0.4, 0.6, mid), "#9a8c6e", "#b3a585"))
    out = mix(smoothstep(-0.055, -0.012, km), floor, out)

    tone = smoothstep(0.2, 0.8, fine)
    out *= mix(tone, "#c9c9c9", "#ffffff")
    out = mix(m["ice"], out, mix(tone, "#d3dde3", "#f4f7f8"))
    out = mix(m["seaice"] * 0.94, out, mix(tone, "#b9ccd6", "#e6eef1"))

    # Darker valleys, lighter crests.
    bump = np.maximum(m["height"], -300)
    near, broad = (bump - gaussian_filter(bump, k, mode="nearest") for k in (2, 7))
    shade = 1 + np.clip(near / 700, -0.22, 0.16) + np.clip(broad / 1500, -0.22, 0.12)
    return (out * shade.reshape(-1, 1)).reshape(*shade.shape, 3)


def encode_slope(height, d):
    """Tangent gradient of the ground in the app's axes, 0.5 = flat. Rise over run g is stored as g / (|g| + 0.02)."""
    g = tangent_gradient(height, d) / 6.371e6
    g = np.stack([g[..., 0], g[..., 2], -g[..., 1]], -1)  # Z-up to Y-up
    return 0.5 + 0.5 * g / (np.linalg.norm(g, axis=-1, keepdims=True) + 0.02)


def encode_height(h):
    """Logarithmic altitude code in 0-1, decoded in materials.ts. Sea level is grey 225.

    Steps are 1 m at the shore and 80 m at 3.5 km depth. Nothing above 45 m is kept: the app only uses
    this map to place water, `relief.bin` carries the mountains.
    """
    return (225 + 225 * np.sign(h) * np.log1p(np.abs(h) / 50) / np.log(131)) / 255


def vertex_heights(height, n, size, gutter):
    """Altitude of the (n + 1)^2 vertices of each face, equal on both sides of every edge."""
    g = np.linspace(0, 1, n + 1)
    s, t = np.meshgrid(g, g)
    values, where = [], []
    for f in range(6):
        u, v = cs.atlas_uv(f, s, t, size, gutter)
        at = [v * height.shape[0] - 0.5, u * height.shape[1] - 0.5]
        values.append(map_coordinates(height, at, order=1, mode="nearest").ravel())
        where.append(cs.directions(f, s, t).reshape(-1, 3))
    values, where = np.concatenate(values), np.round(np.concatenate(where) * 1e5).astype(np.int64)
    _, same = np.unique(where, axis=0, return_inverse=True)
    same = same.ravel()
    return (np.bincount(same, values) / np.bincount(same))[same]


def save(path, a, **options):
    """a: (rows, columns) or (rows, columns, 3) in 0-1, first row at the bottom."""
    Image.fromarray(np.clip(a[::-1] * 255 + 0.5, 0, 255).astype(np.uint8)).save(path, method=4, **options)


def build(era, cfg, src, out):
    size, gutter = cfg["atlas"]["face"], cfg["atlas"]["gutter"]
    maps = np.load(src / "maps.npz")
    maps = {k: maps[k].astype(np.float32) for k in maps.files}
    albedo, slope = [], []
    for f in range(6):
        cell = np.s_[f // 3 * size : (f // 3 + 1) * size, f % 3 * size : (f % 3 + 1) * size]
        d = cs.cell_directions(f, size, gutter)
        m = {k: a[cell] for k, a in maps.items()}
        c = np.clip(colours(d.reshape(-1, 3), m, era["demMa"]), 0, 1)
        albedo.append(np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055))
        slope.append(encode_slope(m["height"], d))
    ice = np.maximum(maps["ice"], maps["seaice"])[1::2, 1::2]
    with ThreadPoolExecutor() as pool:
        jobs = [
            pool.submit(save, out / "albedo.webp", cs.to_atlas(albedo), quality=86),
            pool.submit(save, out / "slope.webp", cs.to_atlas(slope), quality=88),
            # Lossy blocks would show as staircases along the coasts.
            pool.submit(save, out / "height.webp", encode_height(maps["height"]), lossless=True),
            pool.submit(save, out / "ice.webp", ice, quality=88),
        ]
        for job in jobs:
            job.result()
    h = vertex_heights(maps["height"], cfg["meshSubdivisions"], size, gutter)
    np.round(h).astype("<i2").tofile(out / "relief.bin")
