"""Rebuild the Earths from the published data: `npm run earth -- [--force] [era...]`. Needs only uv.

Each step runs again only if its code or its inputs changed since it last succeeded, so a new colour in
surface.py costs a few seconds. --force runs everything again.
"""
import hashlib
import importlib
import json
import pathlib
import sys
import time

HERE = pathlib.Path(__file__).parent
PUBLIC = HERE.parent / "public" / "earth"
CFG = json.loads((HERE / "eras.json").read_text())

BASE = ["eras.json", "cubesphere.py", "noise.py", "sources.py", "relief.py"]
# step -> (code it depends on, files it writes: "build" ones are intermediate, "web" ones are used by the app)
STEPS = {
    "maps": (["maps.py", *BASE], ["build/maps.npz", "build/stats.json"]),
    "clouds": (["clouds.py", "weather.py", "winds.py", *BASE[:4]], ["web/clouds.webp"]),
    "surface": (["surface.py", "maps.py", *BASE], [f"web/{f}" for f in ("albedo.webp", "slope.webp", "height.webp", "ice.webp", "relief.bin")]),
    "regions": (["regions.py", "plates.py", "maps.py", *BASE], ["build/regions.json", "web/regions.webp", "web/coast.bin"]),
}


def digest(files):
    return hashlib.sha256(b"\0".join((HERE / f).read_bytes().replace(b"\r\n", b"\n") for f in files)).hexdigest()


def run(label, stamp, key, outputs, work, force):
    if not force and stamp.exists() and stamp.read_text() == key and all(p.exists() for p in outputs):
        return print(f"{label}: up to date", flush=True)
    stamp.unlink(missing_ok=True)
    start = time.time()
    work()
    stamp.write_text(key)
    print(f"{label}: {time.time() - start:.0f} s", flush=True)


def main(args):
    force = "--force" in args
    wanted = [a for a in args if a != "--force"]
    unknown = set(wanted) - {e["id"] for e in CFG["eras"]}
    if unknown:
        sys.exit(f"unknown era: {', '.join(sorted(unknown))}")

    importlib.import_module("fetch").main()  # only what is missing
    for era in CFG["eras"]:
        if wanted and era["id"] not in wanted:
            continue
        src, out = HERE / "build" / era["id"], PUBLIC / era["id"]
        src.mkdir(parents=True, exist_ok=True)
        out.mkdir(parents=True, exist_ok=True)
        for step, (code, files) in STEPS.items():
            outputs = [(src if f.startswith("build/") else out) / f.split("/")[1] for f in files]
            work = lambda: importlib.import_module(step).build(era, CFG, src, out)
            run(f"{era['id']} {step}", src / f".{step}", digest(code), outputs, work, force)

    stats = [HERE / "build" / e["id"] / f for e in CFG["eras"] for f in ("stats.json", "regions.json")]
    if all(p.exists() for p in stats):
        key = digest(["science.py", "plates.py", "sources.py", "eras.json", *(p.relative_to(HERE) for p in stats)])
        outputs = [HERE.parent / "src" / "data" / "generated" / f"{e['id']}.json" for e in CFG["eras"]]
        run("science", HERE / "build" / ".science", key, outputs, lambda: importlib.import_module("science").main(), force)


if __name__ == "__main__":
    main(sys.argv[1:])
