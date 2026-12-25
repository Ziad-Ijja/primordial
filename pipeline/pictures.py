"""Occasional step - pictures of the genera from Wikimedia Commons -> ../public/life/photos and their credits.

Run by hand (`uv run --project pipeline python pipeline/pictures.py`) when CHOICES changes. Pictures are chosen
one by one, after looking at them, never by search: many files on Commons are filed under the wrong genus, or
show an outdated reconstruction. The first one of each genus opens its record and stands for it in the lists.

Wikimedia asks for one request at a time and a client that says what it is; `api` and `fetch` follow both.
"""
import html
import io
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from PIL import Image, ImageOps

HERE = pathlib.Path(__file__).parent
DATA = HERE.parent / "src" / "data" / "generated"
PHOTOS = HERE.parent / "public" / "life" / "photos"
WIKIMEDIA = {"User-Agent": "NaturalHistoryImagePicker/1.0 (non-commercial educational script; low volume) python-urllib/3.12"}
FREE = re.compile(r"^(CC0|CC BY(-SA)? \d|Public domain|CC-PD)", re.I)
LARGE, SMALL = 960, 400

# Genus -> (file on Commons, what it is, caption with *Latin names*). Captions only say what the source states.
# GROUP marks a picture that is not of the genus itself, for want of a free one: a relative, whose link was checked
# in the Paleobiology Database, or a specimen named no further than the group. The lists say so too.
FOSSIL, RECONSTRUCTION, GROUP = "fossil", "reconstruction", "group"
CHOICES = {
    "Anomalocaris": [
        ("Anomalocaris canadensis (TMP 2023.003.0003), Royal Tyrrell Museum, Drumheller, Alberta, 2025-07-13.jpg", FOSSIL, "*Anomalocaris canadensis*, animal complet, musée Royal Tyrrell"),
        ("20191203 Anomalocaris canadensis.png", RECONSTRUCTION, "*Anomalocaris canadensis*"),
        ("Aria et al. 2020 Anomalocaris canadensis head ROMIP 51212.png", FOSSIL, "Tête et appendices frontaux, schistes de Burgess"),
        ("Anomalocaris canadensis grasping claw, Burgess Shale.jpg", FOSSIL, "Appendice frontal isolé, environ 8,5 cm"),
        ("Anomalocaris ecological.png", RECONSTRUCTION, "*Anomalocaris canadensis* chassant *Isoxys*"),
    ],
    "Opabinia": [
        ("20191108 Opabinia regalis.png", RECONSTRUCTION, "*Opabinia regalis*"),
        ("USNM PAL 57683 Opabinia regalis Image 3.jpg", FOSSIL, "*Opabinia regalis*, spécimen USNM 57683 de la Smithsonian"),
        ("Opabinia v2.png", RECONSTRUCTION, "*Opabinia regalis* dans son milieu"),
        ("USNM 57683 Opabinia regalis head.jpg", FOSSIL, "La tête et la trompe, publiées par Charles Walcott en 1912"),
    ],
    "Hallucigenia": [
        ("NMNH-USNM83935 Hallucigeniasp (cropped).jpg", FOSSIL, "*Hallucigenia sparsa*, spécimen USNM 83935 de la Smithsonian"),
        ("Hallucigenia sparsa 2025.jpg", RECONSTRUCTION, "*Hallucigenia sparsa* sur une éponge"),
        ("20210917 Hallucigenia sparsa interpretations.png", RECONSTRUCTION, "Quatre lectures successives du même animal, de 1977 à 2015"),
        ("HallucigeniaSparsa-ROM-June11-10.jpg", FOSSIL, "*Hallucigenia sparsa*, musée royal de l’Ontario"),
    ],
    "Marrella": [
        ("USNM PAL 57674 Marrella splendens Image 01.jpg", FOSSIL, "*Marrella splendens*, spécimen de référence de l’espèce"),
        ("Marrella.png", RECONSTRUCTION, "*Marrella splendens*"),
        ("Marrella splendens 54.jpg", FOSSIL, "*Marrella splendens*, musée d’histoire naturelle de Maastricht"),
        ("Marella splendens120211.jpg", FOSSIL, "*Marrella splendens*, schistes de Burgess"),
    ],
    "Pikaia": [
        ("NMNH-USNMPAL57628Pikaia.jpg", FOSSIL, "*Pikaia gracilens*, spécimen USNM 57628 de la Smithsonian"),
        ("Pikaia.png", RECONSTRUCTION, "*Pikaia gracilens*, d’après l’étude de 2024 qui retourne l’animal"),
        ("202010 Pikaia gracilens.png", RECONSTRUCTION, "*Pikaia gracilens*, selon la lecture antérieure à 2024"),
        ("Pikaia Burgess Muséum Grenoble 03082017.jpg", FOSSIL, "*Pikaia gracilens*, muséum de Grenoble"),
    ],
    "Olenoides": [
        ("Olenoides superbus, Late Middle Cambrian, Upper Marjum Formation, House Range, Millard County, Utah, USA - Houston Museum of Natural Science - DSC01415.JPG", FOSSIL, "*Olenoides superbus*, Utah"),
        ("USNM PAL 58588b Olenoides serratus Image 7.jpg", FOSSIL, "*Olenoides serratus*, avec ses pattes et ses antennes"),
        ("Olenoides serratus 3d.jpg", RECONSTRUCTION, "*Olenoides serratus*"),
        ("Olenoides serratus oblique with antennas.jpg", FOSSIL, "*Olenoides serratus* en lumière rasante"),
    ],
    "Olenellus": [
        ("Olenellus fowleri CRF.jpeg", FOSSIL, "*Olenellus fowleri*, 15 mm, Nevada"),
        ("Olenellus NT small.jpg", RECONSTRUCTION, "*Olenellus thompsoni*"),
        ("Olenellus clarki 37mm CRF.jpeg", FOSSIL, "*Olenellus clarki*, 37 mm, Californie"),
        ("Olenellus nevadensis CRF.jpg", FOSSIL, "*Olenellus nevadensis*, 22 mm, Californie"),
        ("Olenellus chiefensis cephalon CRF.jpg", FOSSIL, "Tête isolée d’*Olenellus chiefensis*, 10 mm, Nevada"),
    ],
    "Paradoxides": [
        ("Paradoxides gracilis fossil at AMNH.jpg", FOSSIL, "*Paradoxides gracilis*, American Museum of Natural History"),
        ("Paradoxididae - Paradoxides carens.JPG", FOSSIL, "*Paradoxides carens*, musée géologique de Bologne"),
        ("Paradoxides gracilis.JPG", FOSSIL, "*Paradoxides gracilis*, musée d’histoire naturelle de Milan"),
        ("Paradoxides paradoxissimus.jpg", FOSSIL, "*Paradoxides paradoxissimus*, spécimen décrit par Linné"),
    ],
    "Redlichia": [
        ("Trilobite Redlichia.jpg", FOSSIL, "*Redlichia chinensis*, 7,5 cm"),
        ("Redlichia chinensis 2.jpg", FOSSIL, "*Redlichia chinensis*, 15 mm, Guizhou"),
        ("Redlichia rex.jpg", RECONSTRUCTION, "*Redlichia rex* et, plus petite, *Redlichia takooensis*"),
        ("Redlichia chinensis - National Museum of Nature and Science, Tokyo - DSC07733.JPG", FOSSIL, "*Redlichia chinensis*, musée national de Tokyo"),
    ],
    "Agnostus": [
        ("Agnostus pisiformis Kinnekulle 1 CRF.jpg", FOSSIL, "Boucliers d’*Agnostus pisiformis*, 4 mm au plus, Suède"),
        ("Agnostus pisiformis frontal thorax limbs linedrawing.jpg", RECONSTRUCTION, "*Agnostus pisiformis* enroulé, vu de face"),
        ("Agnostus pisiformis fossil trilobites (Alum Shale Formation, upper Middle Cambrian; Andrarum, Scania, Sweden) 2 (15077350689).jpg", FOSSIL, "Une dalle couverte d’*Agnostus pisiformis*, Scanie"),
    ],
    "Blackwelderia": [
        ("BMNH IMG 5534 Blackwelderia sinensis.jpg", FOSSIL, "*Blackwelderia sinensis*, muséum de Pékin"),
    ],
    "Naraoia": [
        ("USNM PAL 57687 Naraoia compacta Image 01.jpg", FOSSIL, "*Naraoia compacta*, spécimen de référence de l’espèce"),
        ("Naraoia magna reconstruction.png", RECONSTRUCTION, "*Naraoia magna*"),
        ("USNM PAL 57687 Naraoia compacta Image 04.jpg", FOSSIL, "Le même spécimen, sous un autre éclairage"),
        ("NaraoiaCompacta-ROM-June11-10.jpg", FOSSIL, "*Naraoia compacta*, musée royal de l’Ontario"),
    ],
    "Haikouichthys": [
        ("Haikouichthys.png", RECONSTRUCTION, "*Haikouichthys ercaicunensis*"),
        ("Haikouichthys-Paleozoological Museum of China.jpg", FOSSIL, "*Haikouichthys ercaicunensis*, musée paléozoologique de Chine"),
        ("Haikouichthys-IVPP.jpg", FOSSIL, "*Haikouichthys ercaicunensis*, autre spécimen du même musée"),
        ("Haikouichthys Frontal.png", RECONSTRUCTION, "*Haikouichthys ercaicunensis*, vu de face"),
    ],
    "Archaeocyathus": [
        ("Archaeocyatha plates (GeoDIL number - 1681).jpg", FOSSIL, "Archéocyathes, le groupe d’*Archaeocyathus* ; le genre n’est pas précisé", GROUP),
        ("Archaeocyathus atlanticus.jpg", RECONSTRUCTION, "*Archaeocyathus atlanticus* ; les couleurs sont supposées"),
        ("Archaeocyatha Plates (GeoDIL number - 1679).jpg", FOSSIL, "Bloc d’archéocyathes ; le genre n’est pas précisé", GROUP),
    ],
    "Meganeura": [
        ("Meganeura monyi MNHN R51142 1.jpg", FOSSIL, "*Meganeura monyi*, spécimen de référence de l’espèce, Muséum de Paris"),
        ("Meganeura.png", RECONSTRUCTION, "*Meganeura monyi*"),
        ("Meganeura monyi wings.jpg", FOSSIL, "Détail des ailes de *Meganeura monyi*"),
        ("Brongniart (1894) Meganeura fossil illustrations.jpg", FOSSIL, "Planche de Charles Brongniart, 1894"),
    ],
    "Arthropleura": [
        ("Arthropleura Reconstruction.jpg", RECONSTRUCTION, "*Arthropleura* sur une plage de sable"),
        ("Arthropleura armata.jpg", FOSSIL, "*Arthropleura armata*, musée Senckenberg"),
        ("ArthropleuraSide.jpg", RECONSTRUCTION, "*Arthropleura*, vue de côté"),
        ("Arthropleura sp. MNHN.F.SOT002122.jpg", FOSSIL, "Jeune individu de Montceau-les-Mines et son moulage"),
        ("Fossil Footprints Arthropleura - geograph.org.uk - 1994274.jpg", FOSSIL, "Piste attribuée à *Arthropleura*, Écosse"),
    ],
    "Lepidodendron": [
        ("Lepidodendron aculeatum life restoration.jpg", RECONSTRUCTION, "Deux hypothèses pour le port de *Lepidodendron aculeatum*"),
        ("Lepidodendron bark, Carboniferous (Pennsylvanian), Lackawanna County, Pennsylvania, USA - Houston Museum of Natural Science - DSC01753.JPG", FOSSIL, "Écorce, Pennsylvanie"),
        ("Lepidodendron aculeatum.jpg", FOSSIL, "Cicatrices des feuilles sur l’écorce de *Lepidodendron aculeatum*"),
        ("Lepidodendron aculeatum crown branches (cropped).jpg", FOSSIL, "Branches de la couronne, quatre mètres de long"),
        ("Lepidodendron leaf.jpg", FOSSIL, "Rameaux feuillés, musée Sedgwick"),
    ],
    "Hylonomus": [
        ("Hylonomus lyelli - MUSE (flipped).jpg", RECONSTRUCTION, "*Hylonomus lyelli*, modèle du musée MUSE ; les couleurs sont supposées"),
        ("Type specimen of Hylonomus lyelli.png", FOSSIL, "*Hylonomus lyelli*, spécimen de référence de l’espèce, muséum de Londres"),
        ("Hylonomus BW.jpg", RECONSTRUCTION, "*Hylonomus lyelli*"),
    ],
    "Edestus": [
        ("Edestus (8074314212).jpg", FOSSIL, "Rangée de dents, muséum de Vienne"),
        ("Edestus recon.png", RECONSTRUCTION, "*Edestus heinrichi* ; le corps est supposé"),
        ("Edestus mirus Hay.jpg", FOSSIL, "Mâchoires du spécimen nommé *Edestus mirus*, aujourd’hui *Edestus minor*"),
        ("Edestus skull drawing.svg", RECONSTRUCTION, "Crâne d’*Edestus*, de profil et de dessus"),
    ],
    "Tullimonstrum": [
        ("Tullimonstrum gregarium 343.JPG", FOSSIL, "*Tullimonstrum gregarium*, musée d’histoire naturelle de Milan"),
        ("Tullimonstrum recon.png", RECONSTRUCTION, "*Tullimonstrum gregarium*"),
        ("Tullimonstrum McCoy et al 2016.png", RECONSTRUCTION, "L’animal vu comme un vertébré, d’après l’étude de 2016"),
        ("Tullimonstrum Mikami et al 2023.png", RECONSTRUCTION, "L’animal d’après l’analyse en 3D de 2023"),
        ("Tullimonstrum gregarium 4334.JPG", FOSSIL, "Autre spécimen du musée de Milan"),
    ],
    "Calamites": [
        ("Calamites stems.JPG", FOSSIL, "Trois tiges de *Calamites*, musée Sedgwick"),
        ("Calamites reconstrucción.png", RECONSTRUCTION, "*Calamites* et le détail de ses feuilles"),
        ("Brackenhall Calamites 034.jpg", FOSSIL, "Tige aplatie, avec ses côtes et ses nœuds"),
        ("Calamites cisti.JPG", FOSSIL, "*Calamites cisti*, musée d’histoire naturelle de Vérone"),
    ],
    "Cordaites": [
        ("Cordaites lungatus JdP.jpg", FOSSIL, "*Cordaites lungatus*, Jardin des Plantes de Paris"),
        ("Cordaites foliatus Commentry.jpg", FOSSIL, "*Cordaites foliatus*, Commentry"),
        ("Creation by Evolution (1928) p166 Cordaites.png", RECONSTRUCTION, "*Cordaites*, dessin de 1928"),
        ("Cordaites leaves.JPG", FOSSIL, "Feuilles de *Cordaites*"),
    ],
    "Dimetrodon": [
        ("Dimetrodon incisivum 01.jpg", FOSSIL, "*Dimetrodon incisivum*, muséum de Karlsruhe"),
        ("Dimetrodon grandis.jpg", RECONSTRUCTION, "*Dimetrodon grandis*"),
        ("Dimetrodon grandis Exhibit Museum of Natural History.JPG", FOSSIL, "Crâne de *Dimetrodon grandis*, université du Michigan"),
        ("Dimetrodon milleri (1).jpg", FOSSIL, "*Dimetrodon milleri*, muséum de Harvard"),
        ("Dimetrodon skeleton.JPG", FOSSIL, "Moulage de squelette, Museum of Ancient Life"),
    ],
    "Eryops": [
        ("Eryops AMNH.jpg", FOSSIL, "*Eryops megacephalus*, American Museum of Natural History"),
        ("Eryops1DB.jpg", RECONSTRUCTION, "*Eryops megacephalus*"),
        ("Eryops megacephalus Tubingen.JPG", FOSSIL, "Crâne et os isolés, Tübingen"),
        ("Eryops megacephalus (cast) at Göteborgs Naturhistoriska Museum 2355.jpg", FOSSIL, "Moulage de crâne, muséum de Göteborg"),
    ],
    "Helicoprion": [
        ("Helicoprion tooth whorl.jpg", FOSSIL, "Spirale de dents, Idaho"),
        ("Helicoprion reccon.png", RECONSTRUCTION, "*Helicoprion davisii* ; le corps est supposé"),
        ("Helicoprion skull diagram (NP).png", RECONSTRUCTION, "La spirale dans la mâchoire, selon le scanner de 2013"),
        ("Karpinsky 1899 Helicoprion bessonowi Fig. 73.png", RECONSTRUCTION, "La spirale sur le museau : hypothèse de Karpinsky en 1899, abandonnée depuis"),
        ("Helicoprion ferrieri (fossil shark tooth whorl) (Skinner Ranch Formation, Lower Permian; Dugout Mountain, Brewster County, Texas, USA) 3 (15336310205).jpg", FOSSIL, "Spirale d’*Helicoprion ferrieri*, Texas"),
    ],
    "Glossopteris": [
        ("Glossopteris.jpg", FOSSIL, "Feuilles de *Glossopteris*, musée Senckenberg"),
        ("Glossopteris fossil seed fern leaves in claystone (Illawarra Coal Measures, Upper Permian; Dunedoo area, New South Wales, Australia) (15448560516).jpg", FOSSIL, "Feuilles dans l’argilite, Nouvelle-Galles du Sud"),
        ("Glossopteris browniana.JPG", FOSSIL, "*Glossopteris browniana*, zoo Artis d’Amsterdam"),
        ("Glossopteris sp., seed ferns, Permian - Triassic - Houston Museum of Natural Science - DSC01765.JPG", FOSSIL, "Dalle de feuilles, musée de Houston"),
    ],
    "Mesosaurus": [
        ("Mesosaurus tenuidens (Brazilië-Vroeg Perm) Naturhistorisches Museum Wenen.jpg", FOSSIL, "*Mesosaurus tenuidens*, Brésil, muséum de Vienne"),
        ("MESOSAURUS.png", RECONSTRUCTION, "*Mesosaurus tenuidens*"),
        ("WDC - Mesosaurus tenuidens.jpg", FOSSIL, "Deux squelettes sur une même dalle, Wyoming Dinosaur Center"),
    ],
    "Diplocaulus": [
        ("Diplocaulus skull WMNH.jpg", FOSSIL, "Crâne de *Diplocaulus*, Texas"),
        ("Diplocaulus recon.png", RECONSTRUCTION, "*Diplocaulus* ; les replis de peau autour de la tête sont supposés"),
        ("Diplocaulus magnicornis Exhibit Museum of Natural History.JPG", FOSSIL, "*Diplocaulus magnicornis*, université du Michigan"),
        ("Holly Diplocaulus WMNH 2.jpg", FOSSIL, "Squelette complet dans sa roche, Texas"),
        ("Diplocaulus vale21DB.jpg", RECONSTRUCTION, "*Diplocaulus* dans son milieu"),
    ],
    "Edaphosaurus": [
        ("Edaphosaurus-Field Museum.jpg", FOSSIL, "*Edaphosaurus pogonias*, Field Museum de Chicago"),
        ("Edaphosaurus NT small.jpg", RECONSTRUCTION, "*Edaphosaurus pogonias*"),
        ("Edaphosaurus boanerges AMNH.jpg", FOSSIL, "*Edaphosaurus boanerges*, American Museum of Natural History"),
        ("Edaphosaurus boanerges (fossil reptile) (Nocona Formation, Lower Permian; Archer County, Texas, USA) 1.jpg", FOSSIL, "*Edaphosaurus boanerges*, Texas"),
    ],
    "Seymouria": [
        ("Seymouria1.jpg", FOSSIL, "*Seymouria baylorensis*, Smithsonian"),
        ("Seymouria2.jpg", RECONSTRUCTION, "*Seymouria baylorensis*"),
        ("Seymouria Tambach Lovers.jpg", FOSSIL, "*Seymouria sanjuanensis*, moulage de deux individus trouvés à Tambach, Allemagne"),
        ("Seymouria baylorensis skel 7.JPG", FOSSIL, "*Seymouria baylorensis*, Muséum de Paris"),
    ],
    "Walchia": [
        ("Walchia sp.jpg", FOSSIL, "Rameau de *Walchia*, Smithsonian"),
        ("Walchia piniformis.jpg", FOSSIL, "*Walchia piniformis*, Sarre, Allemagne"),
        ("Walchia schlotheimii 295 maf Lodeve.jpg", FOSSIL, "*Walchia schlotheimii*, Lodève, Hérault"),
        ("Walchia sp 56.JPG", FOSSIL, "Rameaux de *Walchia*, muséum d’Autun"),
    ],
    "Shenzhousia": [
        ("Meganeura monyi type.jpg", FOSSIL, "*Meganeura monyi*, de la même famille", GROUP),
    ],
    "Levipustula": [
        ("Dictyoclostus sp. (fossil brachiopod) (Byer Sandstone, Lower Mississippian; Chatham, Ohio, USA) 2.jpg", FOSSIL, "*Dictyoclostus*, un brachiopode du même ordre", GROUP),
    ],
    "Choristites": [
        ("Neospirifer dunbari pedunculate.jpg", FOSSIL, "*Neospirifer dunbari*, un brachiopode du même ordre", GROUP),
        ("Neospirifer dunbari hinge.jpg", FOSSIL, "La même coquille, côté charnière", GROUP),
    ],
    "Cancelloceras": [
        ("Gastrioceras carbonarius.jpg", FOSSIL, "*Gastrioceras carbonarius*, de la même famille", GROUP),
    ],
    "Agathiceras": [
        ("Goniatites multiliratus.jpg", FOSSIL, "*Goniatites multiliratus*, un ammonoïde du même ordre", GROUP),
    ],
    "Jakutoproductus": [
        ("Dictyoclostus bassi pedunculate valve CRF.jpeg", FOSSIL, "*Dictyoclostus bassi*, un brachiopode du même ordre", GROUP),
    ],
    "Bandoproductus": [
        ("Productid Permian Texas.JPG", FOSSIL, "Un brachiopode du même ordre, avec ses épines, Permien du Texas", GROUP),
    ],
    "Polythecalis": [
        ("Lithostrotion UMMNH.jpg", FOSSIL, "*Lithostrotion*, un corail colonial du même ordre", GROUP),
    ],
    "Lobatannularia": [
        ("Annularia stellata.jpg", FOSSIL, "*Annularia stellata*, un feuillage de prêle proche", GROUP),
    ],
}


def fetch(url, headers):
    for _ in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(int(e.headers.get("retry-after") or 30) + 2)
    sys.exit("Still refused after several waits: try again later.")


def api(host, **query):
    """MediaWiki answers 200 even when it gives up: an answer without a result must never pass for an empty one."""
    query |= {"format": "json", "formatversion": 2}
    for k in range(5):
        d = json.loads(fetch(f"https://{host}/w/api.php?" + urllib.parse.urlencode(query), WIKIMEDIA))
        time.sleep(3)
        if "error" not in d and "query" in d:
            return d
        time.sleep(20 * (k + 1))
    sys.exit(f"{host}: {d}")


def plain(value):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", value or ""))).strip()


def save(data, name):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    if im.mode in ("P", "LA", "RGBA"):
        im = im.convert("RGBA")
        im = Image.alpha_composite(Image.new("RGBA", im.size, "white"), im)
    im = im.convert("RGB")
    im.thumbnail((LARGE, LARGE))
    im.save(PHOTOS / name, quality=78, method=6)
    size = im.size
    # Lists crop to a frame of 4 by 3: the short side is what has to be sharp.
    im.thumbnail((SMALL * 2, SMALL * 2) if max(size) / min(size) > 2 else (SMALL * 1.35, SMALL * 1.35))
    im.save(PHOTOS / "small" / name, quality=72, method=6)


def credit(artist):
    """Name of the author as it should be shown: no addresses, no note from Commons, no endless list."""
    name = re.sub(r"https?://www\.si\.edu/\S+", "Smithsonian Institution", artist)
    name = re.sub(r"This file was uploaded.*|https?://\S+|email:\S+| at (English Wikipedia|en\.wikipedia)|Creator:| – Talk", "", name)
    name = re.sub(r", modified by.*", " et al.", name)
    if len(name) > 70:
        name = name.split(",")[0] + " et al."
    return re.sub(r"\(\s*\)?$|\s+-\s*$", "", re.sub(r"\s+", " ", name).strip()).strip() or "auteur non précisé"


def file_name(genus, title):
    return f"{genus.lower()}-{re.sub(r'[^a-z0-9]+', '-', pathlib.Path(title).stem.lower()).strip('-')[:40]}.webp"


def cutout(path):
    """True for a drawing on a white ground, which the interface shows whole and without a frame."""
    im = Image.open(path).convert("L")
    w, h = im.size
    edge = [im.getpixel((x, y)) for x in range(0, w, 7) for y in (2, h - 3)]
    edge += [im.getpixel((x, y)) for y in range(0, h, 7) for x in (2, w - 3)]
    return sum(v > 243 for v in edge) > .9 * len(edge)


def main():
    (PHOTOS / "small").mkdir(parents=True, exist_ok=True)
    titles = list(dict.fromkeys("File:" + c[0] for rows in CHOICES.values() for c in rows))
    info = {}
    for i in range(0, len(titles), 25):
        q = api("commons.wikimedia.org", action="query", titles="|".join(titles[i:i + 25]), prop="imageinfo",
                iiprop="url|extmetadata|size", iiurlwidth=LARGE, iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist")["query"]
        back = {n["to"]: n["from"] for n in q.get("normalized", [])}
        for p in q["pages"]:
            assert "imageinfo" in p, f"not on Commons: {p['title']}"
            info[back.get(p["title"], p["title"])] = p["imageinfo"][0]
    wanted = [(genus, info["File:" + row[0]], *row) for genus, rows in CHOICES.items() for row in rows]
    names = {row[2]: file_name(row[0], row[2]) for row in wanted}
    assert len(set(names.values())) == len(wanted), "two pictures would have the same name"
    missing = [row for row in wanted if not (PHOTOS / "small" / names[row[2]]).exists()]
    # Files smaller than a thumbnail are served as they are, and those are rationed: they come last.
    for _, i, title, *_ in sorted(missing, key=lambda row: row[1]["width"] <= LARGE):
        save(fetch(i.get("thumburl") or i["url"], WIKIMEDIA), names[title])
        print(names[title], flush=True)
        time.sleep(1)
    credits = {}
    for genus, i, title, kind, caption, *group in wanted:
        meta = {k: v["value"] for k, v in i["extmetadata"].items()}
        licence = plain(meta.get("LicenseShortName"))
        assert FREE.match(licence), f"{title}: {licence}"
        path = PHOTOS / names[title]
        width, height = Image.open(path).size
        credits.setdefault(genus, []).append({
            "file": path.name, "width": width, "height": height, "kind": kind, "caption": caption,
            "group": bool(group), "cutout": cutout(path),
            "author": credit(plain(meta.get("Artist"))),
            "licence": licence.replace("Public domain", "domaine public"),
            "licenceUrl": meta.get("LicenseUrl"), "page": i["descriptionurl"],
        })
    kept = set(names.values())
    for f in [*PHOTOS.glob("*.webp"), *(PHOTOS / "small").glob("*.webp")]:
        if f.name not in kept:
            f.unlink()
    (DATA / "pictures.json").write_text(json.dumps(credits, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
