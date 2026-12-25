"""Occasional step - silhouettes of the genera from PhyloPic -> ../public/life/*.svg and credits.

Run by hand (`uv run --project pipeline python pipeline/silhouettes.py`) when a genus is added. Images are
chosen one by one, never by search: `kin` names the relative that is drawn when the genus itself has none.
Four leaves with no free image are plain diagrams made here from their diagnostic features.
"""
import concurrent.futures
import json
import pathlib
import re
import urllib.request

HERE = pathlib.Path(__file__).parent
LIFE = HERE.parent / "public" / "life"
CREDITS = HERE.parent / "src" / "data" / "generated" / "silhouettes.json"
TRILOBITE = ("f73e5698-3cbe-4921-86fb-42a070918b41", "Fallotaspis, autre trilobite de l’ordre des Redlichiida")
PRODUCTID = ("350e14ba-b1b6-4458-b59c-8f4eed0dc200", "Echinauris, autre brachiopode de l’ordre des Productida")
GRIFFENFLY = ("c4d2f83d-ac02-4532-a91f-8715ce86eb1f", "Meganeuropsis, autre griffenfly de la même famille")
GONIATITE = ("7f94ad46-8b4d-487c-8e86-f1fb392dcd6f", "une goniatite, sans précision de genre")
IMAGES = {
    "Anomalocaris": "c3b75f48-d943-422b-9234-dc56b39ae01a",
    "Opabinia": "dfb89878-9fc7-4c76-9783-252f984bb5ad",
    "Hallucigenia": "d22339f4-2d2e-42ca-9bec-4c9dfdac2a23",
    "Marrella": "c8e35822-195e-4b93-a6a9-00094cf918be",
    "Pikaia": "6a44c613-2ca4-46db-8bcf-9490964bfa54",
    "Olenellus": "411847f0-d585-42ce-b4c9-682a3b57088f",
    "Naraoia": "1193d82b-4504-42a4-bba2-4239bf691688",
    "Haikouichthys": "2cf72aa7-f948-48db-a1f7-514b6695053b",
    "Archaeocyathus": "0e5f8582-237b-4985-b8b9-243ed830ce35",
    "Paradoxides": TRILOBITE,
    "Redlichia": TRILOBITE,
    "Meganeura": GRIFFENFLY,
    "Shenzhousia": GRIFFENFLY,
    "Arthropleura": "7fd55470-802d-4a0a-9bdd-73e2f828c5a6",
    "Lepidodendron": "b769d118-6fe8-4e52-b2d0-757f4b953f5f",
    "Calamites": ("3882292f-6ed7-487b-ad24-a5e08a7a74dc", "une prêle actuelle, Equisetum giganteum, bien plus petite"),
    "Cordaites": "6cc56ee7-3953-4b51-85a1-f6ee5e99a594",
    "Hylonomus": "9a476c76-f0f2-4ffc-ae46-0e8311e9fe27",
    "Edestus": "159ae6ed-44c2-4654-b2ce-76ec9c03f653",
    "Tullimonstrum": "99409c9f-4be0-4c84-bf4d-7e0bf565298c",
    "Levipustula": PRODUCTID,
    "Jakutoproductus": PRODUCTID,
    "Bandoproductus": PRODUCTID,
    "Choristites": ("c5991eab-ed69-4874-80df-1547b15f6a79", "un Mucrospiriferidae, autre brachiopode de l’ordre des Spiriferida"),
    "Cancelloceras": GONIATITE,
    "Agathiceras": GONIATITE,
    "Dimetrodon": "c5dbbce1-9b2b-4236-a6e3-0d9cd9ab0ff6",
    "Edaphosaurus": "495a81b7-ccf4-4342-ab9f-2302303893df",
    "Eryops": "6c49ad2e-8d4d-4afa-8392-67074ea0a57c",
    "Seymouria": "65ac1b67-3658-4cea-b8e3-165c955bc81e",
    "Diplocaulus": "b4e724c7-45c0-4c61-ba71-0ead12e51298",
    "Helicoprion": "2dc67937-9756-4639-91d1-77f5d748fe9e",
}
AGENT = {"User-Agent": "python-urllib", "Accept": "application/vnd.phylopic.v2+json"}


def leaf(length, width, widest, veins):
    """Leaf blade standing on its stalk; the veins are cut out of it."""
    half = lambda t: width * (t / widest) ** 0.75 if t < widest else width * max(0.0, 1 - ((t - widest) / (1 - widest)) ** 2.4) ** 0.5
    side = [(half(i / 60), length * (1 - i / 60)) for i in range(61)]
    points = [(100 + x, 8 + y) for x, y in side] + [(100 - x, 8 + y) for x, y in reversed(side)]
    edge = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points) + "Z"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{100 - width - 4:.0f} 4 {2 * width + 8:.0f} {length + 26:.0f}"><mask id="m"><path fill="#fff" d="{edge}"/>'
            f'<g fill="none" stroke="#000">{veins(length)}</g></mask><path mask="url(#m)" d="{edge}"/><path d="M98.4 {length - 22}h3.2v50h-3.2z"/></svg>')


def side_veins(length, start, width):
    out = ""
    for i in range(3, 25):
        y = 8 + length * (1 - i / 26)
        for s in (-1, 1):
            out += f'<path stroke-width="{width}" d="M{100 + s * start} {y + 9:.1f}Q{100 + s * 14} {y:.1f} {100 + s * 50} {y - 16:.1f}"/>'
    return out


def walchia():
    """Flat spray: side shoots in two rows, covered with small needle leaves."""
    out = '<path stroke-width="3" d="M100 214V14"/>'
    for i in range(17):
        y, n = 196 - i * 10.5, 62 * (1 - (i / 17) ** 1.6) + 8
        for s in (-1, 1):
            out += f'<path stroke-width="1.6" d="M100 {y:.1f}L{100 + s * n:.1f} {y - n * 0.42:.1f}"/>'
            for k in range(2, int(n / 3)):
                x, h = 100 + s * k * 3, y - k * 3 * 0.42
                out += f'<path stroke-width="1" d="M{x} {h:.1f}l{s * 3.4} -5M{x} {h:.1f}l{s * 5} 1.6"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="24 4 152 214"><g fill="none" stroke="#000" stroke-linecap="round">{out}</g></svg>'


DIAGRAMS = {
    # Glossopteris has a midrib, Gangamopteris has none; both have veins that curve out to the edge.
    "Glossopteris": lambda: leaf(200, 30, 0.62, lambda n: f'<path stroke-width="3" d="M100 {n + 8}V26"/>' + side_veins(n, 3, 0.9)),
    "Gangamopteris": lambda: leaf(180, 42, 0.62, lambda n: "".join(
        f'<path stroke-width="1" d="M{100 + s * (1 + k * 0.5):.1f} {n + 4}Q{100 + s * (3 + k * 2.4):.1f} {n * 0.62:.0f} {100 + s * (4 + k * 6.6):.1f} {n * (0.06 + 0.052 * k):.0f}"/>'
        for k in range(10) for s in (-1, 1))),
    # Strap-shaped leaf with parallel veins, as in all cordaitaleans.
    "Rufloria": lambda: leaf(210, 17, 0.6, lambda n: "".join(f'<path stroke-width="1" d="M{100 + k * 0.6:.1f} {n + 6}C{100 + k * 4:.1f} {n * 0.7:.0f} {100 + k * 4:.1f} {n * 0.4:.0f} {100 + k * 3.4:.1f} 10"/>' for k in range(-4, 5))),
    "Walchia": walchia,
}


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
        return r.read()


def one(item, build):
    genus, choice = item
    uuid, kin = choice if isinstance(choice, tuple) else (choice, None)
    links = json.loads(fetch(f"https://api.phylopic.org/images/{uuid}?build={build}"))
    svg = fetch(links["_links"]["vectorFile"]["href"]).decode("utf-8")
    assert "<svg" in svg and not re.search(r"<script|<image|href=\"http|\son\w+=", svg), genus
    svg = re.sub(r"<\?xml.*?\?>|<!DOCTYPE.*?>|<!--.*?-->|<metadata.*?</metadata>", "", svg, flags=re.S).strip()
    # Digits beyond a tenth of a unit are invisible at the size used.
    size = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg)[1].split()]
    if max(size[2:]) > 300:
        svg = re.sub(r"(\d+\.\d)\d+", r"\1", svg)
    (LIFE / f"{genus.lower()}.svg").write_text(svg, encoding="utf-8")
    licence = links["_links"]["license"]["href"]
    assert "nc" not in licence.split("/"), f"{genus}: {licence}"
    return genus, {"ratio": round(size[2] / size[3], 3), "kin": kin, "author": links.get("attribution"), "licence": licence,
                   "page": f"https://www.phylopic.org/images/{uuid}", "bytes": len(svg)}


def main():
    LIFE.mkdir(parents=True, exist_ok=True)
    build = json.loads(fetch("https://api.phylopic.org/"))["build"]
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        rows = dict(pool.map(lambda i: one(i, build), IMAGES.items()))
    for g, draw in DIAGRAMS.items():
        svg = draw()
        (LIFE / f"{g.lower()}.svg").write_text(svg, encoding="utf-8")
        w, h = map(float, re.search(r'viewBox="\S+ \S+ (\S+) (\S+)"', svg).groups())
        rows[g] = {"ratio": round(w / h, 3), "kin": None, "author": None, "licence": None, "page": None, "bytes": len(svg)}
    for g, r in rows.items():
        print(g, r.pop("bytes"), r["ratio"], r["author"], r["licence"])
    CREDITS.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
