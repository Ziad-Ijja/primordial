"""Before anything else - download the published datasets into raw/ (only the slices we use)."""
import json
import pathlib
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from httpzip import extract

HERE = pathlib.Path(__file__).parent
RAW = HERE / "raw"
ERAS = json.loads((HERE / "eras.json").read_text())["eras"]
DEM = "https://zenodo.org/api/records/5460860/files/Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip/content"
ATLAS = "https://zenodo.org/api/records/5460860/files/Scotese_PaleoAtlas_v3.zip/content"
CLIMATE = "https://zenodo.org/api/records/8237751/files/scotese_08_{}.zip/content"
OXYGEN = "https://raw.githubusercontent.com/Alexjkrause/GEOCARBSULFOR/HEAD/GCBS4_outputs_14_7_2022.zip"


def main():
    jobs = []
    for d in ("dem", "atlas", "climate", "o2"):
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
    o2 = RAW / "o2" / "geocarbsulfor_mc.zip"
    if not o2.exists():
        urllib.request.urlretrieve(OXYGEN, o2)


if __name__ == "__main__":
    main()
