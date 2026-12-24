"""Semi-Lagrangian transport on the sphere: follow the air backwards from every point."""
import numpy as np
from numba import njit, prange


@njit(fastmath=True, cache=True)
def _locate(x, y, z, lats, nlon):
    lat = np.degrees(np.arcsin(min(1.0, max(-1.0, z))))
    n = lats.shape[0]
    # Gauss latitudes are almost evenly spaced: guess, then adjust.
    j = int((lats[0] - lat) / (lats[0] - lats[-1]) * (n - 1))
    j = min(max(j, 0), n - 2)
    while j > 0 and lat > lats[j]:
        j -= 1
    while j < n - 2 and lat < lats[j + 1]:
        j += 1
    fy = min(1.0, max(0.0, (lats[j] - lat) / (lats[j] - lats[j + 1])))
    c = (np.degrees(np.arctan2(y, x)) % 360.0) / 360 * nlon
    i = int(c)
    return j, fy, i % nlon, c - i


@njit(fastmath=True, cache=True)
def _read(g, j, fy, i, fx):
    k = (i + 1) % g.shape[1]
    return (g[j, i] * (1 - fx) + g[j, k] * fx) * (1 - fy) + (g[j + 1, i] * (1 - fx) + g[j + 1, k] * fx) * fy


@njit(fastmath=True, cache=True)
def _cubic(g, j, fy, i, fx):
    ny, nx = g.shape
    out, lo, hi = 0.0, 1e9, -1e9
    wx = (-fx * (1 - fx) * (2 - fx) / 6, (1 - fx * fx) * (2 - fx) / 2, fx * (1 + fx) * (2 - fx) / 2, -fx * (1 - fx * fx) / 6)
    wy = (-fy * (1 - fy) * (2 - fy) / 6, (1 - fy * fy) * (2 - fy) / 2, fy * (1 + fy) * (2 - fy) / 2, -fy * (1 - fy * fy) / 6)
    for b in range(4):
        jj = min(max(j + b - 1, 0), ny - 1)
        for a in range(4):
            v = g[jj, (i + a - 1) % nx]
            out += v * wx[a] * wy[b]
            if 0 < a < 3 and 0 < b < 3:
                lo, hi = min(lo, v), max(hi, v)
    return min(max(out, lo), hi)


@njit(parallel=True, fastmath=True, cache=True)
def advect(q, xyz, wind, lats, dt):
    """Move the lat-lon field q by one time step. dt is in seconds / planet radius."""
    ny, nx = q.shape
    out = np.empty_like(q)
    for j in prange(ny):
        for i in range(nx):
            x, y, z = xyz[j, i, 0] - wind[j, i, 0] * dt, xyz[j, i, 1] - wind[j, i, 1] * dt, xyz[j, i, 2] - wind[j, i, 2] * dt
            r = 1 / np.sqrt(x * x + y * y + z * z)
            out[j, i] = _cubic(q, *_locate(x * r, y * r, z * r, lats, nx))
    return out


@njit(parallel=True, fastmath=True, cache=True)
def trace_back(p, winds, lats, dt):
    """Where the air now at p (n, 3) was len(winds) steps earlier."""
    out = np.empty_like(p)
    nx = winds.shape[2]
    for n in prange(p.shape[0]):
        x, y, z = p[n, 0], p[n, 1], p[n, 2]
        for k in range(winds.shape[0] - 1, -1, -1):
            j, fy, i, fx = _locate(x, y, z, lats, nx)
            w = winds[k]
            x, y, z = (x - _read(w[:, :, 0], j, fy, i, fx) * dt, y - _read(w[:, :, 1], j, fy, i, fx) * dt,
                       z - _read(w[:, :, 2], j, fy, i, fx) * dt)
            r = 1 / np.sqrt(x * x + y * y + z * z)
            x, y, z = x * r, y * r, z * r
        out[n, 0], out[n, 1], out[n, 2] = x, y, z
    return out


@njit(parallel=True, fastmath=True, cache=True)
def read(g, p, lats):
    out = np.empty(p.shape[0], np.float32)
    for n in prange(p.shape[0]):
        out[n] = _cubic(g, *_locate(p[n, 0], p[n, 1], p[n, 2], lats, g.shape[1]))
    return out
