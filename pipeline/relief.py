"""Continuous, eroded relief from the PaleoDEM.

The PaleoDEM is a 0.1 deg grid of altitudes rounded to 40 m. Drawn as is, coasts are staircases and
low plains flicker between 0 and 40 m from one cell to the next. `continuous` recovers the smooth surface
those rounded values stand for; `build` adds detail finer than the grid. Neither moves a coastline by more
than about one grid cell (11 km), nor adds or removes a mountain range.
"""
import numpy as np
from scipy.ndimage import gaussian_filter

import cubesphere as cs
import noise
import sources

CELL = np.radians(0.1)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def continuous(z: np.ndarray) -> np.ndarray:
    """Remove the 40 m rounding: smooth the grid isotropically, more so in flat country than in ranges."""
    lat = np.radians(np.linspace(90, -90, z.shape[0]))
    body = z[:, :-1]
    # A cell shrinks towards the poles, so the east-west width of the filter has to grow in proportion.
    def blur(a, s):
        a = gaussian_filter(a, (s, 0), mode="nearest")
        out = np.empty_like(a)
        width = np.clip(s / np.maximum(np.cos(lat), 0.02), s, 60)
        for level in np.unique(np.round(np.log2(width) * 4)):
            rows = np.round(np.log2(width) * 4) == level
            out[rows] = gaussian_filter(a[rows], (0, 2 ** (level / 4)), mode="wrap")
        return out

    # Coasts are found on clipped heights, otherwise a deep trench would push the shore inland.
    shore = blur(np.clip(body, -160, 200), 2.0) - 20  # 0 | 40 m rounds at 20 m
    wide, near = blur(body, 2.6), blur(body, 1.3)
    k = smoothstep(500, 1600, np.abs(wide))
    inland = wide + (near - wide) * k
    t = smoothstep(60, 170, np.abs(shore))
    h = shore + (inland - shore) * t
    # Land and sea are decided by `shore` alone.
    h = np.where(shore > 0, np.maximum(h, np.minimum(shore, 60)), np.minimum(h, np.maximum(shore, -60)))
    return np.concatenate([h, h[:, :1]], 1).astype(np.float32)


def tangent_gradient(h, d):
    """Gradient of a cell of the atlas as 3D tangent vectors, in metres per radian."""
    hs, ht = np.gradient(h, axis=1), np.gradient(h, axis=0)
    ds, dt = np.gradient(d, axis=1), np.gradient(d, axis=0)
    a, b, c = (ds * ds).sum(-1), (ds * dt).sum(-1), (dt * dt).sum(-1)
    det = a * c - b * b
    return ((c * hs - b * ht) / det)[..., None] * ds + ((a * ht - b * hs) / det)[..., None] * dt


def build(z, d, seed):
    """Relief for the directions `d` of one atlas cell. z: output of `continuous`."""
    size = d.shape[0]
    p = d.reshape(-1, 3)
    grid = lambda a: a.reshape(size, size)

    # Capes and bays below the grid size: the map is read about half a cell to the side.
    bend = noise.vector_fbm(p, 45, 6, seed + 500, gain=0.64) * 3.4 * CELL
    q = p + bend
    q /= np.linalg.norm(q, axis=-1, keepdims=True)
    lon, lat = cs.lonlat(q)
    base = grid(sources.sample(z, lon, lat, order=3))
    up, down = np.maximum(base, 0), np.maximum(-base, 0)

    # Massifs and hills give the slopes a shape; water then cuts them.
    warp = p + noise.vector_fbm(p, 14, 4, seed + 70) * 0.03
    massif = grid(noise.fbm(warp, 26, 5, seed + 3, gain=0.55))
    ridge = grid(noise.fbm(warp, 34, 4, seed + 1, ridged=True, gain=0.5))
    inland = smoothstep(0, 260, up)
    high = smoothstep(500, 1900, up)
    # Plains are not all alike: some provinces are dissected into hills, others stay flat.
    province = smoothstep(-0.22, 0.30, grid(noise.fbm(p, 5, 4, seed + 60)))
    rough = inland * (60 + 190 * province + 0.10 * up) * (1 - high) + 0.42 * up * high
    body = base + rough * (massif * 1.3 + ridge * 0.35 * high)
    g = tangent_gradient(body, d).reshape(-1, 3)
    cut = grid(noise.gullies(p, g, 44, 4, seed + 9, 9000.0))
    basins = grid(noise.gullies(p, g, 13, 3, seed + 29, 4000.0)) * (1 - high)
    depth = inland * (30 + 90 * province + 0.13 * up + 0.10 * up * high)
    detail = body - base + cut * depth + basins * inland * (60 + 0.10 * up)
    abyssal = grid(noise.fbm(p, 40, 6, seed + 40, gain=0.55)) * 200 * smoothstep(1200, 3200, down)
    height = base + np.where(base > 0, np.maximum(detail, -0.72 * up), 0) + abyssal
    return {"base": base, "height": height, "cut": (cut * (0.35 + 0.65 * np.maximum(province, high)) + 0.6 * basins) * inland}
