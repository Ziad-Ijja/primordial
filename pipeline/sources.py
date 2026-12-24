"""Readers for the raw datasets, all returned north-up with longitude starting at 180W.

Orientation is not taken from file metadata (the PaleoDEM latitude axis is wrong with
respect to its data): it was established by correlating land masks with the published
PaleoAtlas, and `check_orientation` asserts it on every build.
"""
import pathlib

import netCDF4
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, percentile_filter

RAW = pathlib.Path(__file__).parent / "raw"


def dem(age: int) -> np.ndarray:
    f = next((RAW / "dem").glob(f"*_{age}Ma.nc"))
    return heal(np.array(netCDF4.Dataset(f)["z"][:], dtype=np.float32))


def heal(z: np.ndarray, reach: int = 30) -> np.ndarray:
    """Close the seam the PaleoDEMs carry at 180 deg (up to 3 km of mismatch) and at the poles.

    The step is spread over `reach` columns (3 deg) on each side; poles are smoothed below.
    """
    z = z[:, :-1].copy()
    step = z[:, 0] - z[:, -1]
    ramp = 0.5 * (1 - np.arange(reach) / reach) ** 2
    z[:, :reach] -= step[:, None] * ramp
    z[:, -reach:] += step[:, None] * ramp[::-1]
    # Around the poles the grid is pinched into radial streaks: smooth it isotropically on a
    # polar plane (0.7 deg), fully inside 4 deg and fading out at 9 deg.
    step_deg, n = 0.05, 481
    ax = (np.arange(n) - n // 2) * step_deg
    x, y = np.meshgrid(ax, ax)
    col = (np.degrees(np.arctan2(y, x)) + 180) % 360 * 10
    colat = np.minimum(np.hypot(x, y) * 10, 170)
    rows = np.arange(90)
    lon = np.radians(np.arange(z.shape[1]) / 10 - 180)
    t = np.clip((rows / 10 - 4) / 5, 0, 1)
    keep = (t * t * (3 - 2 * t))[:, None]
    for north in (True, False):
        band = (z if north else z[::-1])[:180]
        plane = map_coordinates(np.concatenate([band, band[:, :1]], 1), [colat, col], order=1, mode="nearest")
        plane = gaussian_filter(plane, 0.7 / step_deg, mode="nearest")
        r = rows[:, None] / 10
        at = [r * np.sin(lon) / step_deg + n // 2, r * np.cos(lon) / step_deg + n // 2]
        band[:90] = band[:90] * keep + map_coordinates(plane, at, order=1) * (1 - keep)
    return np.concatenate([z, z[:, :1]], 1)


def climate(slice_id: str, var: str) -> np.ndarray:
    """Monthly climatology (12, lat, lon), mean of three 20-year model averages. tas/tos degC, pr mm/yr."""
    files = sorted((RAW / "climate").glob(f"*_{slice_id}_*_{var}.nc"))
    assert len(files) == 3, (slice_id, var, files)
    a = np.mean([np.ma.filled(netCDF4.Dataset(f)[var][:, 0].astype(float), np.nan) for f in files], 0)
    a = a.transpose(0, 2, 1)
    return a - 273.15 if var == "tas" else a


def sample(grid: np.ndarray, lon, lat, lon0=-180.0, order=1) -> np.ndarray:
    """Sample a north-up global grid whose first/last rows are the poles."""
    h, w = grid.shape
    if w % 2:  # DEM repeats its first meridian
        grid, w = grid[:, :-1], w - 1
    pad = 3
    g = np.concatenate([grid[:, -pad:], grid, grid[:, :pad]], 1)
    x = ((lon - lon0) % 360) / 360 * w + pad
    y = (90 - lat) / 180 * (h - 1)
    return map_coordinates(g, [y, x], order=order, mode="nearest", output=np.float32, prefilter=order > 1)


def area_mean(a: np.ndarray) -> float:
    w = np.cos(np.radians(np.linspace(90, -90, a.shape[0])))[:, None] * np.ones(a.shape[1])
    return float((a * w).sum() / w.sum())


def check_orientation(age: int, slice_id: str) -> dict:
    lon, lat = np.meshgrid(np.arange(-179.5, 180), np.arange(89.5, -90, -1))
    img = Image.open(next((RAW / "atlas").glob(f"*_{age}.jpg"))).convert("RGB").resize((360, 180), Image.BOX)
    rgb = np.asarray(img).astype(float)
    atlas = rgb[..., 2] <= rgb[..., 0] + 25
    land = sample(dem(age), lon, lat) > 0
    model = np.isnan(climate(slice_id, "tos")[0]).astype(np.float32)
    gcm = sample(model, lon, lat, order=0) > 0.5
    r = {"dem_vs_atlas": np.corrcoef(land.ravel(), atlas.ravel())[0, 1],
         "climate_vs_dem": np.corrcoef(land.ravel(), gcm.ravel())[0, 1]}
    assert min(r.values()) > 0.8, f"map orientation mismatch at {age} Ma: {r}"
    return {k: round(float(v), 3) for k, v in r.items()}


def atlas_ice(age: int) -> np.ndarray:
    """Ice extent drawn in the PaleoAtlas (0-1, north-up).

    Ice is painted near-white; the black present-day outlines are filtered out and
    snow-capped tropical ranges are excluded by keeping only latitudes poleward of 35 S.
    """
    img = Image.open(next((RAW / "atlas").glob(f"*_{age}.jpg"))).convert("RGB").resize((1800, 900), Image.BOX)
    rgb = percentile_filter(np.asarray(img).astype(np.float32), 65, size=(9, 9, 1), mode="nearest")
    lo, hi = rgb.min(-1), rgb.max(-1)
    ice = ((lo > 165) & (hi - lo < 34)).astype(np.float32)
    ice[: int((90 + 35) / 180 * 900)] = 0
    land = sample(dem(age), *np.meshgrid(np.linspace(-180, 180, 1800, False), np.linspace(90, -90, 900))) > 0
    k = gaussian_filter(land.astype(np.float32), 5, mode=("nearest", "wrap"))
    return np.clip(gaussian_filter(ice * land, 5, mode=("nearest", "wrap")) / np.maximum(k, 0.05), 0, 1)
