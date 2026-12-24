"""Equi-angular cube-sphere shared by the map builder and the Blender script.

A cube-sphere has no polar pinch, which matters here: Gondwana sits on the South
Pole in all three eras. Axes are Blender's (Z up): lon 0 is +X, lon 90E is +Y.
Faces are packed 3x2 in one atlas; each cell keeps a gutter so mip-maps never
bleed between unrelated faces.
"""
import numpy as np

# (normal, u axis, v axis) with u x v = normal, so no face is mirrored.
FACES = np.array(
    [
        [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
        [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
        [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
        [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
        [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
    ],
    dtype=np.float64,
)


def directions(face: int, s: np.ndarray, t: np.ndarray) -> np.ndarray:
    """Unit vectors for face coordinates in [0, 1] (values outside extend past the edge)."""
    n, u, v = FACES[face]
    a = np.tan((s * 2 - 1) * np.pi / 4)[..., None]
    b = np.tan((t * 2 - 1) * np.pi / 4)[..., None]
    d = n + a * u + b * v
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


def cell_directions(face: int, size: int, gutter: int) -> np.ndarray:
    """Direction of every texel of one atlas cell, row 0 at the bottom (v = 0)."""
    c = (np.arange(size) + 0.5 - gutter) / (size - 2 * gutter)
    s, t = np.meshgrid(c, c)
    return directions(face, s, t)


def to_atlas(cells) -> np.ndarray:
    """Pack six (size, size, ...) cells into (2*size, 3*size, ...), bottom row first."""
    return np.concatenate([np.concatenate(cells[r * 3 : r * 3 + 3], 1) for r in (0, 1)], 0)


def atlas_uv(face: int, s, t, size: int, gutter: int):
    k = 1 - 2 * gutter / size
    g = gutter / size
    return ((face % 3) + g + s * k) / 3, ((face // 3) + g + t * k) / 2


def fill_gutters(atlas: np.ndarray, size: int, gutter: int) -> None:
    """Copy into each cell's gutter the texels of the neighbouring faces it overlaps, in place."""
    inside = np.zeros((size, size), bool)
    inside[gutter:-gutter, gutter:-gutter] = True
    rows, cols = np.nonzero(~inside)
    c = (np.arange(size) + 0.5 - gutter) / (size - 2 * gutter)
    for f in range(6):
        d = directions(f, c[cols], c[rows])
        other = np.argmax(d @ FACES[:, 0].T, -1)
        n, u, v = np.moveaxis(FACES[other], 1, 0)
        depth = (d * n).sum(-1)
        s, t = (np.arctan((d * axis).sum(-1) / depth) * 2 / np.pi + 0.5 for axis in (u, v))
        x, y = (np.clip((k * (size - 2 * gutter)).astype(int), 0, size - 2 * gutter - 1) + gutter for k in (s, t))
        atlas[f // 3 * size + rows, f % 3 * size + cols] = atlas[other // 3 * size + y, other % 3 * size + x]


def lonlat(d: np.ndarray):
    return np.degrees(np.arctan2(d[..., 1], d[..., 0])), np.degrees(np.arcsin(np.clip(d[..., 2], -1, 1)))
