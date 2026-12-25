"""Step 4 - the ancient continents: web/regions.webp and build/regions.json.

  regions.webp   red = continent (position in plates.REGIONS, times ID_STEP), green = distance to its
                 outline, positive on land, blue = land or continental shelf. The globe reads it to find and
                 outline the continent under the pointer
  regions.json   for each continent: area, latitudes, climate, relief, silhouette, and what it is today
  coast.bin      today's coastlines at their ancient position

Everything is measured on the same grids as the globe. The continent of a place comes from the plate model
(plates.py); land that falls between two plates goes to the nearest one.
"""
import json

import contourpy
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, label
from scipy.spatial import cKDTree

import cubesphere as cs
import plates
import relief
import sources
from maps import LAPSE

RADIUS = 6371.0
FACE, REACH_KM, ID_STEP = 512, 160.0, 20
SHELF = -200.0  # m, usual limit of the continental shelf
MIN_LAND = 0.05  # million km2 under which a continent counts as drowned and is described by its shelf
SUBREGIONS = {
    "Northern America": "Amérique du Nord", "Central America": "Amérique centrale", "Caribbean": "Caraïbes",
    "South America": "Amérique du Sud", "Antarctica": "Antarctique", "Australia and New Zealand": "Australie",
    "Southern Asia": "Asie du Sud", "South-Eastern Asia": "Asie du Sud-Est", "Eastern Asia": "Asie de l’Est",
    "Central Asia": "Asie centrale", "Western Asia": "Moyen-Orient",
    **dict.fromkeys(("Eastern Africa", "Middle Africa", "Northern Africa", "Southern Africa", "Western Africa"), "Afrique"),
    **dict.fromkeys(("Eastern Europe", "Northern Europe", "Southern Europe", "Western Europe"), "Europe"),
}

SHORT = {"République populaire de Chine": "Chine"}


def grid(step):
    lon, lat = np.meshgrid(np.arange(-180 + step / 2, 180, step), np.arange(90 - step / 2, -90, -step))
    return lon, lat, np.cos(np.radians(lat)) * (RADIUS * np.radians(step)) ** 2 / 1e6


def simplify(p, tol):
    """Ramer-Douglas-Peucker."""
    if len(p) < 3:
        return p
    a, b = p[0], p[-1]
    n = np.hypot(*(b - a))
    d = np.abs((b - a)[0] * (p - a)[:, 1] - (b - a)[1] * (p - a)[:, 0]) / n if n > 1e-9 else np.hypot(*(p - a).T)
    i = int(np.argmax(d))
    return np.concatenate([simplify(p[: i + 1], tol)[:-1], simplify(p[i:], tol)]) if d[i] > tol else np.array([a, b])


def svg_path(x, y, field, tol, min_size):
    """Closed outlines of field > 0 as an SVG path, small specks left out."""
    field = np.pad(field, 1, constant_values=-1.0)
    x, y = (np.concatenate([[2 * a[0] - a[1]], a, [2 * a[-1] - a[-2]]]) for a in (x, y))
    out = []
    for line in contourpy.contour_generator(x, y, field).lines(0.0):
        if np.ptp(line, 0).max() < min_size:
            continue
        half = len(line) // 2
        p = np.concatenate([simplify(line[: half + 1], tol)[:-1], simplify(line[half:], tol)[:-1]])
        if len(p) > 2:
            out.append("M" + "L".join(f"{a:.1f} {b:.1f}" for a, b in p) + "Z")
    return "".join(out).replace(".0 ", " ").replace(".0L", "L").replace(".0Z", "Z")


def smooth_index(era, age, step=0.5):
    """Continent of any place as blurred votes on a grid, so that sutures come out as smooth lines."""
    lon, lat, _ = grid(step)
    ids = plates.region_index(era, plates.plate_ids(lon, lat, age, age))
    index = plates.fill(lon.ravel(), lat.ravel(), ids, 1500).reshape(lon.shape)
    votes = [gaussian_filter((index == i).astype(np.float32), 1.2, mode=("nearest", "wrap")) for i in range(len(plates.REGIONS[era]) + 1)]
    pole = lambda v: np.concatenate([v[:1] * 0 + v[:1].mean(), v, v[-1:] * 0 + v[-1:].mean()])  # rows at +-90
    return [pole(v) for v in votes]


def vote(votes, lon, lat, margins=False):
    """1-based continent at each place, from `smooth_index`. With `margins`, also how far each candidate is ahead
    of the best of the others: a smooth field that crosses zero on the border."""
    h, w = votes[0].shape
    x = (np.asarray(lon) + 180) % 360 / 360 * w - 0.5
    y = np.clip((90 - np.asarray(lat)) / 180 * (h - 2) + 0.5, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.minimum(np.floor(y).astype(int), h - 2)
    fx, fy = (x - x0).astype(np.float32), (y - y0).astype(np.float32)
    best, index = np.full(np.shape(x), -1, np.float32), np.zeros(np.shape(x), np.uint8)
    scores = []
    for i, v in enumerate(votes):
        a = (v[y0, x0 % w] * (1 - fx) + v[y0, (x0 + 1) % w] * fx) * (1 - fy) + (v[y0 + 1, x0 % w] * (1 - fx) + v[y0 + 1, (x0 + 1) % w] * fx) * fy
        index = np.where(a > best, i, index).astype(np.uint8)
        best = np.maximum(a, best)
        if margins:
            scores.append(a)
    if not margins:
        return index
    return index, {i: scores[i] - np.max(scores[:i] + scores[i + 1 :], axis=0) for i in np.unique(index)}


def outline_points(field, d):
    """Dense 3D points along field = 0 on one atlas cell."""
    out = []
    for line in contourpy.contour_generator(z=field).lines(0.0):
        t = np.linspace(0, 1, 4, endpoint=False)[:, None, None]
        q = (line[:-1] * (1 - t) + line[1:] * t).reshape(-1, 2)
        x0, y0 = np.minimum(q.astype(int), np.array(d.shape[1::-1]) - 2).T
        fx, fy = (q[:, 0] - x0)[:, None], (q[:, 1] - y0)[:, None]
        p = (d[y0, x0] * (1 - fx) + d[y0, x0 + 1] * fx) * (1 - fy) + (d[y0 + 1, x0] * (1 - fx) + d[y0 + 1, x0 + 1] * fx) * fy
        out.append(p)
    return np.concatenate(out) if out else np.empty((0, 3))


def texture(cfg, src, out, votes):
    size, gutter = cfg["atlas"]["face"], cfg["atlas"]["gutter"]
    base = np.load(src / "maps.npz")["base"]
    lines, borders, shelves, cells = [], [], [], []
    for f in range(6):
        d = cs.cell_directions(f, size, gutter)
        h = base[f // 3 * size : (f // 3 + 1) * size, f % 3 * size : (f % 3 + 1) * size]
        lines.append(outline_points(h, d))
        shelves.append(outline_points(h - SHELF, d))
        step = slice(None, None, 4)
        coarse = d[step, step]
        for margin in vote(votes, *cs.lonlat(coarse), margins=True)[1].values():
            suture = outline_points(margin, coarse)
            if len(suture):
                lon, lat = cs.lonlat(suture / np.linalg.norm(suture, axis=-1, keepdims=True))
                # Only where land continues on both sides; elsewhere the coast is the outline.
                lines.append(suture[sources.sample(texture.dem, lon, lat) > 0])
                borders.append(suture)

    def distance(points, d):
        p = np.concatenate(points)
        tree = cKDTree(p / np.linalg.norm(p, axis=-1, keepdims=True))
        km = tree.query(d.reshape(-1, 3), distance_upper_bound=1.2 * REACH_KM / RADIUS, workers=-1)[0] * RADIUS
        return np.minimum(km, REACH_KM).reshape(d.shape[:2])

    faces = [cs.cell_directions(f, FACE, gutter * FACE // size) for f in range(6)]
    outline, border, shelf = (distance(points, np.concatenate(faces)) for points in (lines, borders, shelves))
    for f, d in enumerate(faces):
        rows = slice(f * FACE, (f + 1) * FACE)
        k = size // FACE
        land = base[f // 3 * size : (f // 3 + 1) * size, f % 3 * size : (f % 3 + 1) * size].reshape(FACE, k, FACE, k).mean((1, 3))
        km = outline[rows] * np.where(land > 0, 1, -1)
        # Distance inside the continent to its own edge (the shelf break or a neighbour), negative in the deep sea.
        # Never exactly zero, so that the sign can be read back from a single texel.
        ground = land > SHELF
        edge = np.where(ground, np.minimum(shelf[rows], border[rows]), -shelf[rows]) / REACH_KM * 127
        edge = np.where(ground, np.maximum(edge, 1), np.minimum(edge, -1))
        cells.append(np.stack([vote(votes, *cs.lonlat(d)) * ID_STEP, np.round(128 + km / REACH_KM * 127), np.round(128 + edge)], -1))
    # Row 0 of the atlas is v = 0, like the other textures.
    Image.fromarray(cs.to_atlas(cells).astype(np.uint8)[::-1]).save(out / "regions.webp", lossless=True, method=6)


def countries(step):
    """Present-day land on a grid: index into the list of (French name, part of the world), -1 at sea."""
    k = 5
    w, h = round(360 / step) * k, round(180 / step) * k
    img = Image.new("I", (w, h), 0)
    draw = ImageDraw.Draw(img)
    feats = json.loads((sources.RAW / "borders" / "ne_50m_admin_0_countries.geojson").read_text(encoding="utf-8"))["features"]
    names, rings = [], []
    for f in feats:
        p, g = f["properties"], f["geometry"]
        names.append((SHORT.get(p["NAME_FR"], p["NAME_FR"]), SUBREGIONS.get(p["SUBREGION"], "Océanie")))
        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            for j, ring in enumerate(poly):
                r = np.array(ring)[:, :2]
                rings.append((np.ptp(r[:, 0]) * np.ptp(r[:, 1]), 0 if j else len(names), r))
    for _, value, r in sorted(rings, key=lambda a: -a[0]):  # enclaves are drawn over their hole
        draw.polygon([((x + 180) / 360 * w, (90 - y) / 180 * h) for x, y in r], fill=value)
    return np.asarray(img)[k // 2 :: k, k // 2 :: k] - 1, names


def equal_earth(lon, lat):
    """Equal Earth projection (Savric, Patterson & Jenny 2018), 360 units wide, y down."""
    a1, a2, a3, a4 = 1.340264, -0.081106, 0.000893, 0.003796
    t = np.arcsin(np.sqrt(3) / 2 * np.sin(np.radians(lat)))
    x = 2 * np.sqrt(3) * np.radians(lon) * np.cos(t) / (3 * (9 * a4 * t**8 + 7 * a3 * t**6 + 3 * a2 * t**2 + a1))
    y = a4 * t**9 + a3 * t**7 + a2 * t**3 + a1 * t
    return x * 66.5, -y * 66.5


def world_path(mask, step, min_size):
    """Outline of a present-day mask (rows from north to south) on the Equal Earth map."""
    lon, lat = np.arange(-180 + step / 2, 180, step), np.arange(90 - step / 2, -90, -step)
    field = np.pad(gaussian_filter(mask.astype(np.float32), 0.6) - 0.5, 1, constant_values=-1.0)
    lon, lat = np.pad(lon, 1, mode="edge"), np.pad(lat, 1, mode="edge")
    out = []
    for line in contourpy.contour_generator(z=field).lines(0.0):
        x, y = equal_earth(np.interp(line[:, 0], np.arange(len(lon)), lon), np.interp(line[:, 1], np.arange(len(lat)), lat))
        p = np.stack([x, y], -1)
        if np.ptp(p, 0).max() < min_size:
            continue
        half = len(p) // 2
        p = np.concatenate([simplify(p[: half + 1], 0.35)[:-1], simplify(p[half:], 0.35)[:-1]])
        if len(p) > 2:
            out.append("M" + "L".join(f"{a:.1f} {b:.1f}" for a, b in p) + "Z")
    return "".join(out)


def today(era, step=0.5):
    """Present-day land carried by the plates of each continent."""
    lon, lat, area = grid(step)
    index, names = countries(step)
    land = index >= 0
    region = np.zeros(lon.shape, int)
    region[land] = plates.fill(lon[land], lat[land], plates.region_index(era["id"], plates.plate_ids(lon[land], lat[land], 0, era["demMa"])), 150)
    labels = [np.array([n[k] for n in names] + [""], dtype=object)[index] for k in (0, 1)]
    # A country counts whole for one part of the world in the source; two of them straddle several.
    labels[1][(labels[0] == "Russie") & ((lon > 60) | (lon < -100))] = "Asie du Nord"
    labels[1][(labels[0] == "France") & (lat < 20) & (lon < -40)] = "Amérique du Sud"
    out = []
    for i in range(1, len(plates.REGIONS[era["id"]]) + 1):
        m = region == i
        total = area[m].sum()
        by = lambda key: sorted(((k, 100 * area[m & (labels[key] == k)].sum() / total) for k in set(labels[key][m])), key=lambda a: -a[1])
        pick = lambda rows, n, floor: [{"name": k, "percent": round(float(v), 1)} for k, v in rows[:n] if v >= floor]
        out.append({"landMkm2": round(float(total), 1), "countries": pick(by(0), 8, 1.0), "parts": pick(by(1), 8, 1.0),
                    "path": world_path(m, step, 1.2)})
    return out, world_path(land, step, 1.6)


def coastlines(era, out, step=0.25):
    """Present-day coastlines where their plates stood: web/coast.bin, int16 lon and lat x 100, 32767 ends a line."""
    land = countries(step)[0] >= 0
    lines = []
    for line in contourpy.contour_generator(z=gaussian_filter(land.astype(np.float32), 0.7, mode=("nearest", "wrap"))).lines(0.5):
        if np.ptp(line, 0).max() * step < 1.5:
            continue
        half = len(line) // 2
        p = np.concatenate([simplify(line[: half + 1], 0.4)[:-1], simplify(line[half:], 0.4)])
        p = np.stack([-180 + (p[:, 0] + 0.5) * step, 90 - (p[:, 1] + 0.5) * step], -1)
        then, last = plates.rotate(p, era["demMa"]), None
        for a, b in zip(p, then):
            if b is None:
                last = None
                continue
            if last is not None:
                # Two neighbours that ended up at a different distance ride different plates: the line stops there.
                gap = lambda u, v: np.linalg.norm(plates.xyz(*u) - plates.xyz(*v))
                if abs(gap(a, last[0]) - gap(b, last[1])) > 0.004:
                    lines.append((32767, 32767))
            else:
                lines.append((32767, 32767))
            lines.append((round(b[0] * 100), round(b[1] * 100)))
            last = (a, b)
    np.array([*lines, (32767, 32767)], "<i2").tofile(out / "coast.bin")


def silhouette(z, votes, i, centre):
    """The continent seen from above its centre, equal-area, 1 unit = 100 km: land and flooded shelf."""
    lon0, lat0 = np.radians(centre)
    ax = np.arange(-110, 110.1, 0.5) * 100 / RADIUS
    x, y = np.meshgrid(ax, ax)
    r = np.hypot(x, y)
    c = 2 * np.arcsin(np.clip(r / 2, 0, 1))
    s = np.where(r > 0, np.sin(c) / np.maximum(r, 1e-9), 1)
    lat = np.degrees(np.arcsin(np.clip(np.cos(c) * np.sin(lat0) + y * s * np.cos(lat0), -1, 1)))
    lon = np.degrees(lon0 + np.arctan2(x * s, np.cos(lat0) * np.cos(c) - y * s * np.sin(lat0)))
    lon = (lon + 180) % 360 - 180
    h = np.where((vote(votes, lon, lat) == i) & (r < 1.95), sources.sample(z, lon, lat), -9000)
    u = ax * RADIUS / 100
    draw = lambda level: svg_path(u, -u, np.clip((h - level) / 60, -1, 1), 0.35, 1.6)
    on = np.argwhere(h > SHELF)
    box = [round(float(v), 1) for v in (u[on[:, 1].min()], -u[on[:, 0].max()], u[on[:, 1].max()], -u[on[:, 0].min()])]
    return {"land": draw(0.0), "shelf": draw(SHELF), "box": box}


def build(era, cfg, src, out):
    z = relief.continuous(sources.dem(era["demMa"]))
    texture.dem = z
    votes = smooth_index(era["id"], era["demMa"])
    texture(cfg, src, out, votes)
    coastlines(era, out)

    lon, lat, area = grid(0.25)
    index, h = vote(votes, lon, lat), sources.sample(z, lon, lat)
    ice = sources.sample(sources.atlas_ice(era["demMa"]), lon, lat) > 0.5
    tas, pr = (sources.climate(era["climateSlice"], v) for v in ("tas", "pr"))
    z_model = gaussian_filter(np.maximum(z, 0), (12, 18), mode=("nearest", "wrap"))
    lapse = LAPSE * (np.maximum(h, 0) - sources.sample(z_model, lon, lat))
    months = [sources.sample(m, lon, lat) - lapse for m in tas]
    rain = np.maximum(sources.sample(pr.mean(0), lon, lat), 0)
    p = plates.xyz(lon, lat)
    now, world = today(era)

    regions = []
    for i, key in enumerate(plates.REGIONS[era["id"]], 1):
        land, shelf = (index == i) & (h > 0), (index == i) & (h > SHELF)
        drowned = area[land].sum() < MIN_LAND
        m = shelf if drowned else land
        w = area[m]
        mean = lambda a: float((a[m] * w).sum() / w.sum())
        monthly = [mean(t) for t in months]
        annual = sum(months) / 12
        by_heat = np.argsort(annual[m])
        heat = np.cumsum(w[by_heat]) / w.sum()
        across = [round(float(annual[m][by_heat][np.searchsorted(heat, q)])) for q in (0.05, 0.95)]
        centre = (p[m] * w[:, None]).sum(0)
        centre /= np.linalg.norm(centre)
        # Label: well inside the land, close to the centre.
        inside, coast = p[m][::7], p[~m & (np.abs(h) < 4000)][::11]
        d = cKDTree(coast).query(inside)[0]
        at = inside[np.argmax(np.minimum(d, 0.12) - 0.10 * np.linalg.norm(inside - centre, axis=-1))]
        # Extreme latitudes, leaving out islets of less than 1 % of the continent.
        parts, count = label(m)
        sizes = np.bincount(parts.ravel(), area.ravel(), count + 1)
        main = lat[m & (sizes[parts] >= 0.01 * w.sum())]
        bands = [round(float(area[m & (lat >= b) & (lat < b + 10)].sum()), 2) for b in range(-90, 90, 10)]
        to_ll = lambda v: [round(float(a), 1) for a in cs.lonlat(v)]
        regions.append({
            "id": key, "label": to_ll(at), "centre": to_ll(centre), "drowned": bool(drowned),
            "radiusDeg": round(float(np.degrees(np.quantile(np.arccos(np.clip(p[m] @ centre, -1, 1)), 0.98)))),
            "landMkm2": round(float(area[land].sum()), 2), "shelfMkm2": round(float(area[shelf & ~land].sum()), 2),
            "latitudes": [round(float(main.min() - 0.125)), round(float(main.max() + 0.125))], "latitudeBands": bands,
            "climate": {"meanC": round(mean(annual), 1), "acrossC": across, "coldestMonthC": round(min(monthly), 1),
                        "warmestMonthC": round(max(monthly), 1), "rainMm": round(mean(rain), -1),
                        "dryPercent": round(100 * mean(rain < 250)), "icePercent": round(100 * mean(ice))},
            "topM": None if drowned else round(float(np.quantile(h[m], 0.999)), -2),
            "silhouette": silhouette(z, votes, i, cs.lonlat(centre)), "today": now[i - 1],
        })
        print(f"  {key}: {regions[-1]['landMkm2']} + {regions[-1]['shelfMkm2']} Mkm2, {regions[-1]['latitudes']}, "
              f"{regions[-1]['climate']}, {regions[-1]['topM']} m, "
              + ", ".join(f"{c['name']} {c['percent']}" for c in now[i - 1]["countries"][:5]), flush=True)
    (src / "regions.json").write_text(json.dumps({"regions": regions, "world": world}, ensure_ascii=False), encoding="utf-8")
