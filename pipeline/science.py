"""Step 4 - sourced facts for the interface -> ../src/data/generated/*.json

  fossils     Paleobiology Database occurrences, rotated to the map age with the PALEOMAP
              plate model (GPlates Web Service), i.e. the same frame as the PaleoDEM
  continents  present-day craton anchor points rotated the same way
  atmosphere  HadCM3L statistics, GEOCARBSULFOR O2, GEOCARB III CO2
"""
import io
import json
import pathlib
import time
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import scipy.io

import sources

HERE = pathlib.Path(__file__).parent
ERAS = json.loads((HERE / "eras.json").read_text())["eras"]
OUT = HERE.parent / "src" / "data" / "generated"

# taxon -> occurrence window in Ma (stages that overlap the era, not just the map year)
TAXA = {
    "cambrian": ((521, 485.4), ["Anomalocaris", "Opabinia", "Hallucigenia", "Marrella", "Pikaia", "Olenoides"]),
    "carboniferous": ((323.4, 298.9), ["Meganeura", "Arthropleura", "Lepidodendron", "Hylonomus", "Edestus", "Tullimonstrum"]),
    "permian": ((298.9, 272), ["Dimetrodon", "Eryops", "Helicoprion", "Glossopteris", "Mesosaurus", "Diplocaulus"]),
}
# present-day lon, lat of a stable point on each block
ANCHORS = {
    "cambrian": {"Laurentia": (-88, 50), "Baltica": (30, 60), "Sibérie": (105, 64), "Gondwana": (22, 0),
                 "Avalonia": (-1.5, 52.5), "Chine du Sud": (108, 27), "Chine du Nord": (112, 38)},
    "carboniferous": {"Laurussia": (-88, 52), "Gondwana": (22, -8), "Sibérie": (100, 64), "Kazakhstania": (70, 48),
                      "Chine du Sud": (108, 27), "Chine du Nord": (112, 38)},
    "permian": {"Laurussia": (-88, 52), "Gondwana": (22, -8), "Sibérie": (100, 64), "Chine du Sud": (108, 27),
                "Chine du Nord": (112, 38), "Cimmérie": (88, 33)},
}


def get(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return json.load(r)
        except Exception:
            if k == 3:
                raise
            time.sleep(2 * (k + 1))


def rotate(points, age):
    out = []
    for i in range(0, len(points), 80):
        pts = ",".join(f"{a:.3f},{b:.3f}" for a, b in points[i : i + 80])
        q = urllib.parse.urlencode({"points": pts, "time": age, "model": "PALEOMAP"}, safe=",")
        out += get(f"https://gws.gplates.org/reconstruct/reconstruct_points/?{q}")["coordinates"]
    return out


def fossils(era):
    (old, young), taxa = TAXA[era["id"]]
    dem = sources.dem(era["demMa"])

    def one(t):
        q = urllib.parse.urlencode({"base_name": t, "show": "coords,loc", "limit": "all"})
        rec = get(f"https://paleobiodb.org/data1.2/occs/list.json?{q}")["records"]
        info = get(f"https://paleobiodb.org/data1.2/taxa/single.json?name={t}&show=attr,class")["records"][0]
        rec = [r for r in rec if r["eag"] <= old + 5 and r["lag"] >= young - 5 and r["eag"] > young and r["lag"] < old]
        sites = {}
        for r in rec:
            sites.setdefault((round(float(r["lng"]), 1), round(float(r["lat"]), 1)), []).append(r)
        xy = rotate(list(sites), era["demMa"]) if sites else []
        kept = []
        for (k, rs), (lon, lat) in zip(sites.items(), xy):
            if abs(lon) > 360 or abs(lat) > 90:  # the service returns 999 when it has no plate
                continue
            kept.append({"lon": round(lon, 2), "lat": round(lat, 2), "n": len(rs), "country": rs[0].get("cc2"),
                         "ageMa": [max(r["eag"] for r in rs), min(r["lag"] for r in rs)]})
        z = [float(sources.sample(dem, np.array([s["lon"]]), np.array([s["lat"]]))[0]) for s in kept]
        print(f"  {t}: {len(rec)} occ, {len(kept)}/{len(sites)} sites, on continental crust "
              f"{sum(v > -1500 for v in z)}/{len(z)}, {info.get('att')}")
        return {"attribution": info.get("att"), "occurrences": sum(s["n"] for s in kept), "sites": kept}

    with ThreadPoolExecutor(3) as pool:  # nearly all the time is spent waiting for the servers
        return dict(zip(taxa, pool.map(one, taxa)))


def continents(era):
    a = ANCHORS[era["id"]]
    dem, out = sources.dem(era["demMa"]), []
    for name, (lon, lat) in zip(a, rotate(list(a.values()), era["demMa"])):
        if abs(lon) > 360:
            print("  no plate for", name)
            continue
        z = float(sources.sample(dem, np.array([lon]), np.array([lat]))[0])
        print(f"  {name}: {lon:.1f}, {lat:.1f} z={z:.0f} m")
        assert z > -1500, f"{name} falls in the deep ocean"
        out.append({"name": name, "lon": round(lon, 2), "lat": round(lat, 2)})
    return out


def oxygen(age):
    raw = zipfile.ZipFile(sources.RAW / "o2" / "geocarbsulfor_mc.zip").read("outputs_14_7_2022.mat")
    m = scipy.io.loadmat(io.BytesIO(raw), squeeze_me=True, struct_as_record=False)["mc_outputs"]
    i = int(np.argmin(np.abs(np.ravel(m.medians.time) + age)))
    lo, mid, hi = np.nanpercentile(m.O2_percent[i], [16, 50, 84])
    return {"median": round(float(mid), 1), "low": round(float(lo), 1), "high": round(float(hi), 1)}


GEOCARB_III = {510: 22.39725, 310: 1.254083, 290: 1.326288}  # RCO2, NOAA/WDC Paleo #2002-051


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for era in ERAS:
        print(era["id"])
        stats = json.loads((HERE / "build" / era["id"] / "stats.json").read_text())
        data = {
            "id": era["id"],
            "mapMa": era["demMa"],
            "climate": {k: stats[k] for k in ("gmstC", "landPercent", "landIcePercent")},
            "o2Percent": oxygen(era["demMa"]),
            "co2Ratio": round(GEOCARB_III[era["demMa"]], 1),
            "continents": continents(era),
            "fossils": fossils(era),
        }
        (OUT / f"{era['id']}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
