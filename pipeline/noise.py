"""Procedural noise evaluated on points of the unit sphere, so that nothing shows at the atlas seams."""
import numpy as np
from numba import njit, prange


@njit(fastmath=True, cache=True)
def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 1440662683 + seed * 982451653) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return h ^ (h >> 16)


@njit(fastmath=True, cache=True)
def _grad(ix, iy, iz, x, y, z, seed):
    h = _hash(ix, iy, iz, seed) & 15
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
            # Rotate between octaves: hides the lattice, which otherwise shows as straight streaks.
            x, y, z = (
                2.03 * (0.36 * x + 0.48 * y - 0.80 * z) + 17.3,
                2.03 * (-0.80 * x + 0.60 * y) + 5.1,
                2.03 * (0.48 * x + 0.64 * y + 0.60 * z) + 9.7,
            )
        out[i] = s / n
    return out


def vector_fbm(p, freq, octaves, seed, gain=0.5):
    return np.stack([fbm(p, freq, octaves, seed + 31 * i, gain=gain) for i in range(3)], -1)


@njit(parallel=True, fastmath=True, cache=True)
def gullies(p, grad, freq, octaves, seed, steep):
    """Branching valleys running down the slopes, in [-1, 1] (crest = 1), after R. S. Johansen's erosion filter.

    p: unit vectors; grad: tangent gradient of the terrain, in metres per radian.
    Every octave draws stripes parallel to the local slope, then adds their own slope to the terrain,
    so that the next, finer octave branches off the previous one. `steep` is the slope (m/rad) at which
    valleys reach full depth; flat ground gets none.
    """
    n = p.shape[0]
    out = np.empty(n, np.float32)
    tau = 2 * np.pi
    for i in prange(n):
        px, py, pz = p[i, 0], p[i, 1], p[i, 2]
        gx, gy, gz = grad[i, 0] / steep, grad[i, 1] / steep, grad[i, 2] / steep
        total, amp, norm, f, mask = 0.0, 1.0, 0.0, freq, 1.0
        for o in range(octaves):
            slope = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-9
            # Stripe direction: along the contour, i.e. up x slope.
            sx = (py * gz - pz * gy) / slope
            sy = (pz * gx - px * gz) / slope
            sz = (px * gy - py * gx) / slope
            x, y, z = px * f, py * f, pz * f
            ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
            wc, ws, w = 0.0, 0.0, 1e-9
            for a in range(-1, 3):
                for b in range(-1, 3):
                    for c in range(-1, 3):
                        h = _hash(ix + a, iy + b, iz + c, seed + o)
                        dx = x - (ix + a + ((h & 1023) / 1023 - 0.5) * 0.8)
                        dy = y - (iy + b + (((h >> 10) & 1023) / 1023 - 0.5) * 0.8)
                        dz = z - (iz + c + (((h >> 20) & 1023) / 1023 - 0.5) * 0.8)
                        d2 = dx * dx + dy * dy + dz * dz
                        if d2 > 2.25:
                            continue
                        k = np.exp(-2.6 * d2) - 0.00288
                        ph = (dx * sx + dy * sy + dz * sz) * tau * 0.72
                        wc += k * np.cos(ph)
                        ws += k * np.sin(ph)
                        w += k
            m = np.sqrt(wc * wc + ws * ws) + 1e-9
            sharp = min(1.0, m / w * 2.2) / m  # equal depth everywhere except where stripes disagree
            wc, ws = wc * sharp, ws * sharp
            on = min(1.0, slope)
            on = on * (2 - on)
            total += amp * wc * on * mask
            norm += amp
            # Feed the new valley walls back into the slope (amplitude falls as 1/f: constant steepness).
            k = -ws * on * 1.25
            gx, gy, gz = gx + sx * k, gy + sy * k, gz + sz * k
            mask *= 1 - 0.45 * (1 - abs(wc)) * on
            amp *= 0.52
            f *= 2.03
        out[i] = total / norm
    return out


@njit(parallel=True, fastmath=True, cache=True)
def lerp(k, a, b):
    """Blend two (n, 3) arrays. Lives here because numba recompiles a file each time it is edited."""
    out = np.empty((k.size, 3), np.float32)
    for i in prange(k.size):
        for c in range(3):
            out[i, c] = a[i, c] + (b[i, c] - a[i, c]) * k[i]
    return out
