"""Before anything else - download the published datasets into raw/ (only the slices we use)."""
import io
import json
import pathlib
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

from httpzip import extract

HERE = pathlib.Path(__file__).parent
RAW = HERE / "raw"
ERAS = json.loads((HERE / "eras.json").read_text())["eras"]
DEM = "https://zenodo.org/api/records/5460860/files/Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip/content"
ATLAS = "https://zenodo.org/api/records/5460860/files/Scotese_PaleoAtlas_v3.zip/content"
CLIMATE = "https://zenodo.org/api/records/8237751/files/scotese_08_{}.zip/content"
OXYGEN = "https://raw.githubusercontent.com/Alexjkrause/GEOCARBSULFOR/HEAD/GCBS4_outputs_14_7_2022.zip"
PLATES = "https://repo.gplates.org/webdav/pmm/paleomap/{}.zip"  # Scotese 2016, doi:10.5281/zenodo.10596610
WANTED = {"StaticPolygons": "*Polygons.gpml", "Rotations": "*.rot"}
BORDERS = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson"
# All dated occurrences of animals and plants whose age range lies mostly inside the window of the era.
FOSSILS = "https://paleobiodb.org/data1.2/occs/list.json?base_name={}&max_ma={}&min_ma={}&show=coords,class,loc&limit=all"


def save(url, path):
    if not path.exists():
        part = path.with_suffix(".part")
        urllib.request.urlretrieve(url, part)
        part.replace(path)


def unpack(name):
    if not any((RAW / "plates").glob(WANTED[name])):
        archive = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(PLATES.format(name), timeout=120).read()))
        for n in archive.namelist():
            if n.endswith((".rot", ".gpml")):
                (RAW / "plates" / n.rsplit("/", 1)[-1]).write_bytes(archive.read(n))


def main():
    jobs = []
    for d in ("dem", "atlas", "climate", "o2", "plates", "borders", "fossils"):
        (RAW / d).mkdir(parents=True, exist_ok=True)
    ages = "|".join(str(e["demMa"]) for e in ERAS)
    slices = "|".join(e["climateSlice"] for e in ERAS)
    if len(list((RAW / "dem").glob("*.nc"))) < len(ERAS):
        jobs.append((DEM, rf"_({ages})Ma\.nc$", RAW / "dem"))
    if len(list((RAW / "atlas").glob("*.jpg"))) < len(ERAS):
        jobs.append((ATLAS, rf"_({ages})\.jpg$", RAW / "atlas"))
    for v in ("tas", "pr", "tos"):
        if len(list((RAW / "climate").glob(f"*_{v}.nc"))) < 3 * len(ERAS):
            jobs.append((CLIMATE.format(v), rf"_0?({slices})_.*_M[135]_", RAW / "climate"))
    with ThreadPoolExecutor(5) as pool:
        for names in pool.map(lambda j: extract(*j), jobs):
            print("\n".join(names))
        rest = [pool.submit(unpack, n) for n in WANTED]
        rest.append(pool.submit(save, BORDERS, RAW / "borders" / "ne_50m_admin_0_countries.geojson"))
        for e in ERAS:
            for kind in ("Metazoa", "Plantae"):
                rest.append(pool.submit(save, FOSSILS.format(kind, *e["fossilsMa"]), RAW / "fossils" / f"occ_{e['id']}_{kind}.json"))
        for r in rest:
            r.result()
    o2 = RAW / "o2" / "geocarbsulfor_mc.zip"
    if not o2.exists():
        urllib.request.urlretrieve(OXYGEN, o2)


if __name__ == "__main__":
    main()
