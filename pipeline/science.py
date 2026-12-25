"""Step 5 - sourced facts for the interface -> ../src/data/generated/*.json

  fossils     Paleobiology Database occurrences, moved to the map age with the PALEOMAP plate model,
              i.e. the same frame as the PaleoDEM; each site carries the continent it belongs to
  regions     the continents measured by regions.py, with the genera most often reported on each
  atmosphere  HadCM3L statistics, GEOCARBSULFOR O2, GEOCARB III CO2
"""
import collections
import io
import json
import pathlib
import re
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import scipy.io

import plates
import sources

HERE = pathlib.Path(__file__).parent
ERAS = json.loads((HERE / "eras.json").read_text())["eras"]
OUT = HERE.parent / "src" / "data" / "generated"

# Genera with a sheet in src/data/taxa.ts.
TAXA = {
    "cambrian": ["Anomalocaris", "Opabinia", "Hallucigenia", "Marrella", "Pikaia", "Olenoides", "Olenellus", "Paradoxides",
                 "Agnostus", "Redlichia", "Blackwelderia", "Naraoia", "Haikouichthys", "Archaeocyathus", "Epiphyton"],
    "carboniferous": ["Meganeura", "Arthropleura", "Hylonomus", "Edestus", "Tullimonstrum", "Shenzhousia", "Levipustula",
                      "Choristites", "Cancelloceras", "Lepidodendron", "Calamites", "Cordaites", "Angaropteridium"],
    "permian": ["Dimetrodon", "Edaphosaurus", "Eryops", "Seymouria", "Diplocaulus", "Mesosaurus", "Helicoprion", "Eurydesma",
                "Agathiceras", "Jakutoproductus", "Bandoproductus", "Polythecalis", "Glossopteris", "Gangamopteris",
                "Walchia", "Rufloria", "Lobatannularia", "Lepidodendron"],
}

# Classes and phyla of the Paleobiology Database, in French. The first match wins.
ANIMALS = {
    "Trilobita": "trilobite", "Archaeocyatha": "archéocyathe", "Conodonta": "conodonte", "Insecta": "insecte",
    "Ostracoda": "ostracode", "Cephalopoda": "céphalopode", "Bivalvia": "bivalve", "Gastropoda": "gastéropode",
    "Helcionelloida": "mollusque primitif", "Anthozoa": "corail", "Crinoidea": "crinoïde", "Chondrichthyes": "poisson cartilagineux",
    "Osteichthyes": "vertébré", "Actinopterygii": "poisson osseux", "Amphibia": "amphibien", "Reptilia": "reptile", "Arachnida": "arachnide", "Myriapoda": "myriapode",
    "Coeloscleritophora": "chancelloriide", "Hydrozoa": "hydrozoaire", "Brachiopoda": "brachiopode", "Bryozoa": "bryozoaire",
    "Hyolitha": "hyolithe", "Porifera": "éponge", "Mollusca": "mollusque", "Echinodermata": "échinoderme", "Arthropoda": "arthropode",
}
AGNOSTIDS = "agnostide"
# Filed under Brachiopoda in the database, but these are plated animals close to its ancestry.
TOMMOTIIDS = {"Dailyatia", "Lapworthella", "Micrina", "Paterimitra", "Eccentrotheca", "Sunnaginia"}
# The database has no usable class for most fossil plants, so the genera shown are described one by one.
FERN, HORSETAIL, LYCOPSID, SEEDFERN = "fougère", "prêle géante", "lycopside", "plante à graines"
PLANTS = {
    "Pecopteris": FERN, "Prynadaeopteris": FERN, "Sphenopteris": "fougère ou plante à graines", "Neuropteris": SEEDFERN,
    "Odontopteris": SEEDFERN, "Alethopteris": SEEDFERN, "Callipteris": SEEDFERN, "Emplectopteris": SEEDFERN,
    "Callipteridium": SEEDFERN, "Taeniopteris": SEEDFERN, "Angaropteridium": SEEDFERN, "Paragondwanidium": SEEDFERN,
    "Rhacopteris": "feuillage de fougère", "Mariopteris": SEEDFERN, "Glossopteris": "glossoptéridale", "Gangamopteris": "glossoptéridale",
    "Vertebraria": "racine de glossoptéridale", "Cordaites": "cordaïtale", "Noeggerathiopsis": "cordaïtale", "Rufloria": "cordaïtale",
    "Crassinervia": "écaille de cordaïtale", "Nephropsis": "écaille de cordaïtale", "Zamiopteris": SEEDFERN,
    "Walchia": "conifère", "Lebachia": "conifère", "Ernestiodendron": "conifère", "Calamites": HORSETAIL, "Annularia": HORSETAIL,
    "Asterophyllites": HORSETAIL, "Paracalamites": HORSETAIL, "Phyllotheca": HORSETAIL, "Schizoneura": HORSETAIL,
    "Koretrophyllites": HORSETAIL, "Lobatannularia": HORSETAIL, "Sphenophyllum": "sphénophyllale", "Lepidodendron": LYCOPSID,
    "Sigillaria": LYCOPSID, "Stigmaria": "racine de lycopside", "Lepidostrobophyllum": LYCOPSID, "Archaeosigillaria": LYCOPSID,
    "Tingia": "noeggerathiale", "Vojnovskya": "cordaïtale",
}
# Spores and pollen, dispersed seeds and marine algae are left out of the plant lists.
NOT_LEAVES = re.compile(r"sporites$|spora$|pollenites$|carpites$|carpus$|(Florin|Falcispor|Lueckispor|Protohaploxyp|Samarops)", re.I)
ALGAE = {"Chlorophyta", "Rhodophyta"}


def get(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return json.load(r)
        except Exception:
            if k == 3:
                raise
            time.sleep(2 * (k + 1))


def occurrences(era):
    """Every dated fossil of the era: genus, collection, present-day place and continent."""
    out = []
    for kind in ("Metazoa", "Plantae"):
        rec = json.loads((sources.RAW / "fossils" / f"occ_{era['id']}_{kind}.json").read_text(encoding="utf-8"))["records"]
        for r in rec:
            if r.get("gnl"):
                out.append({**r, "kind": kind, "genus": r["gnl"].split(" ")[0], "at": (round(float(r["lng"]), 1), round(float(r["lat"]), 1))})
    places = sorted({r["at"] for r in out})
    lon, lat = np.array(places).T
    ids = plates.region_index(era["id"], plates.plate_ids(lon, lat, 0, era["demMa"]))
    where = dict(zip(places, plates.fill(lon, lat, ids, 300)))
    names = [None, *plates.REGIONS[era["id"]]]
    for r in out:
        r["region"] = names[where[r["at"]]]
    return out


def fossils(era, occ):
    def one(t):
        info = get(f"https://paleobiodb.org/data1.2/taxa/single.json?name={t}&show=attr")["records"][0]
        sites = collections.defaultdict(list)
        for r in occ:
            if r["genus"] == t:
                sites[r["at"]].append(r)
        kept = []
        for (k, rs), xy in zip(sites.items(), plates.rotate(list(sites), era["demMa"])):
            if xy:
                kept.append({"lon": round(xy[0], 2), "lat": round(xy[1], 2), "n": len(rs), "country": rs[0].get("cc2"),
                             "ageMa": [max(r["eag"] for r in rs), min(r["lag"] for r in rs)], "region": rs[0]["region"]})
        by = collections.Counter(s["region"] for s in kept)
        print(f"  {t}: {len(kept)}/{len(sites)} sites, {info.get('att')}, {dict(by)}")
        assert kept, t
        return {"attribution": info.get("att"), "occurrences": sum(s["n"] for s in kept), "sites": kept}

    with ThreadPoolExecutor(3) as pool:
        return dict(zip(TAXA[era["id"]], pool.map(one, TAXA[era["id"]])))


def animal_group(r):
    if r.get("cll") == "Artiopoda" and "gnost" in (r.get("odl") or "") + r["genus"]:
        return AGNOSTIDS
    if r["genus"] in TOMMOTIIDS:
        return "tommotiide"
    return ANIMALS.get(r.get("cll")) or ANIMALS.get(r.get("phl"))


def record(occ, region, plants):
    """Genera found in the most collections of a continent; at most three per group of animals."""
    here = [r for r in occ if r["region"] == region]
    out = {"collections": len({r["cid"] for r in here})}
    for key, kind, n, per_group in (("animals", "Metazoa", 8, 3), ("plants", "Plantae", 6, 6)):
        seen, info = collections.defaultdict(set), {}
        for r in here:
            leaf = r.get("phl") not in ALGAE and not NOT_LEAVES.search(r["genus"])
            if r["kind"] == kind and (kind == "Metazoa" or (plants and leaf)):
                seen[r["genus"]].add(r["cid"])
                info[r["genus"]] = animal_group(r) if kind == "Metazoa" else PLANTS.get(r["genus"])
        rows, used = [], collections.Counter()
        for g, c in sorted(seen.items(), key=lambda a: (-len(a[1]), a[0])):
            if len(rows) == n or len(c) < 2:
                break
            if info[g] is None:
                print("   no French group for", g, len(c))
                continue
            if used[info[g]] < per_group:
                used[info[g]] += 1
                rows.append({"genus": g, "group": info[g], "collections": len(c)})
        out[key] = rows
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
        built = json.loads((HERE / "build" / era["id"] / "regions.json").read_text(encoding="utf-8"))
        occ = occurrences(era)
        data = {
            "id": era["id"],
            "mapMa": era["demMa"],
            "climate": {k: stats[k] for k in ("gmstC", "landPercent", "landIcePercent")},
            "o2Percent": oxygen(era["demMa"]),
            "co2Ratio": round(GEOCARB_III[era["demMa"]], 1),
            "fossilsMa": era["fossilsMa"],
            "regions": [{**r, "record": record(occ, r["id"], era["landPlants"])} for r in built["regions"]],
            "world": built["world"],
            "fossils": fossils(era, occ),
        }
        (OUT / f"{era['id']}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
