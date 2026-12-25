"""Which ancient continent a place belonged to, from the PALEOMAP plate model (Scotese 2016), offline.

The model cuts the present-day crust into plates and gives the motion of each. A plate is attached to an
ancient continent by the tables below, so nothing is drawn by hand: the outline of a continent on the globe,
the present-day countries it became and the fossils listed for it all follow from the same plate numbers.
"""
import functools

import numpy as np
import pygplates as pg
from scipy.spatial import cKDTree

import sources

MODEL = sources.RAW / "plates"

LAURENTIA = [101, 102, 103, 104, 105, 106, 123, 124, 131, 132, 133, 134, 204, 303, 309, 311, 313, 317, 318]
BALTICA = [301, 310, 319, 510]
AVALONIA = [108, 315]  # New England to eastern Newfoundland, England and Wales, Belgium
VARISCAN = [304, 305, 306, 320]  # Iberia, France and southern Germany, Sardinia: welded to Laurussia by 310 Ma
GONDWANA = [109, 201, 202, 203, 205, *range(262, 268), 290, 291, 307, 501, 502, 503, 504, 505, 508, 530, 531, 701,
            702, 704, 707, 709, 712, 714, 715, 716, *range(776, 785), 801, 802, 872]
# Iran, Afghanistan, Tibet, Sibumasu: the model starts to move them away from Gondwana between 310 and 300 Ma.
CIMMERIA = [506, 507, 512, 612, 613, 616, 619]
SIBERIA, KAZAKHSTANIA, AMURIA, TARIM = [401, 405], [402, 407], [628], [601]
NORTH_CHINA, SOUTH_CHINA = [604], [611, 615, 621]  # the model keeps Indochina (615) fixed to South China

LATE = {
    "laurussia": LAURENTIA + BALTICA + AVALONIA + VARISCAN,
    "gondwana": GONDWANA,
    "siberia": SIBERIA,
    "kazakhstania": KAZAKHSTANIA,
    "amuria": AMURIA,
    "tarim": TARIM,
    "north-china": NORTH_CHINA,
    "south-china": SOUTH_CHINA,
}
REGIONS = {
    # Amuria is left out of the Cambrian: the map only shows a few islets there, and its place is conjectural.
    "cambrian": {
        "laurentia": LAURENTIA,
        "baltica": BALTICA,
        "avalonia": AVALONIA,
        "siberia": SIBERIA,
        "gondwana": GONDWANA + VARISCAN + CIMMERIA,
        "north-china": NORTH_CHINA,
        "south-china": SOUTH_CHINA,
        "tarim": TARIM,
    },
    "carboniferous": {**LATE, "gondwana": GONDWANA + CIMMERIA},
    "permian": {**LATE, "cimmeria": CIMMERIA},
}


@functools.cache
def model():
    polygons = pg.FeatureCollection(str(next(MODEL.glob("*Polygons.gpml"))))
    return polygons, pg.RotationModel(str(next(MODEL.glob("*.rot"))))


def xyz(lon, lat):
    a, b = np.radians(lon), np.radians(lat)
    return np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1)


def plate_ids(lon, lat, time: float, valid_at: float) -> np.ndarray:
    """Plate under each point of the map at `time`, among the plates that exist at `valid_at`. 0: none."""
    polygons, rotations = model()
    known = [f for f in polygons if f.is_valid_at_time(float(valid_at))]
    part = pg.PlatePartitioner(known, rotations, reconstruction_time=float(time))
    found = (part.partition_point((float(b), float(a))) for a, b in zip(np.ravel(lon), np.ravel(lat)))
    return np.array([p.get_feature().get_reconstruction_plate_id() if p else 0 for p in found])


def region_index(era: str, ids: np.ndarray) -> np.ndarray:
    """1-based position of each plate's continent in REGIONS[era]; 0 when the plate belongs to none."""
    table = {p: i + 1 for i, plates in enumerate(REGIONS[era].values()) for p in plates}
    return np.array([table.get(int(p), 0) for p in ids], np.int32)


def fill(lon, lat, index, reach_km: float) -> np.ndarray:
    """Give the points that fall between two plates to the nearest continent, up to `reach_km` away."""
    out, p, known = index.copy(), xyz(lon, lat), index > 0
    d, i = cKDTree(p[known]).query(p[~known], distance_upper_bound=reach_km / 6371)
    out[~known] = np.where(np.isfinite(d), np.append(index[known], 0)[i], 0)
    return out


def rotate(points, age: float):
    """Present-day (lon, lat) points at their position at `age`. None where no plate of that age exists."""
    _, rotations = model()
    lon, lat = np.array(points, float).reshape(-1, 2).T
    out = []
    for a, b, p in zip(lon, lat, plate_ids(lon, lat, 0, age)):
        if p:
            y, x = (rotations.get_rotation(float(age), int(p)) * pg.PointOnSphere(b, a)).to_lat_lon()
        out.append((x, y) if p else None)
    return out
