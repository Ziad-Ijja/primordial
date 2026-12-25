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
# SCENE is an artist's view: the animal or the plant in its surroundings, where setting and behaviour are imagined.
# The same scene may serve several genera that it shows.
FOSSIL, RECONSTRUCTION, SCENE, GROUP = "fossil", "reconstruction", "scene", "group"
CHOICES = {
    "Anomalocaris": [
        ("Anomalocaris canadensis (TMP 2023.003.0003), Royal Tyrrell Museum, Drumheller, Alberta, 2025-07-13.jpg", FOSSIL, "*Anomalocaris canadensis*, animal complet, musée Royal Tyrrell"),
        ("20191203 Anomalocaris canadensis.png", RECONSTRUCTION, "*Anomalocaris canadensis*"),
        ("Aria et al. 2020 Anomalocaris canadensis head ROMIP 51212.png", FOSSIL, "Tête et appendices frontaux, schistes de Burgess"),
        ("Anomalocaris canadensis grasping claw, Burgess Shale.jpg", FOSSIL, "Appendice frontal isolé, environ 8,5 cm"),
        ("Anomalocaris ecological.png", SCENE, "*Anomalocaris canadensis* chassant *Isoxys*"),
        ("Diorama of the Burgess Shale Biota (Middle Cambrian) - anomalocaridid, sponges 1.jpg", SCENE, "Un radiodonte au-dessus des éponges, diorama du Museum of the Rockies ; le genre n’est pas précisé", GROUP),
    ],
    "Opabinia": [
        ("20191108 Opabinia regalis.png", RECONSTRUCTION, "*Opabinia regalis*"),
        ("USNM PAL 57683 Opabinia regalis Image 3.jpg", FOSSIL, "*Opabinia regalis*, spécimen USNM 57683 de la Smithsonian"),
        ("Opabinia v2.png", SCENE, "Deux *Opabinia regalis* parmi les éponges et les algues des schistes de Burgess"),
        ("USNM 57683 Opabinia regalis head.jpg", FOSSIL, "La tête et la trompe, publiées par Charles Walcott en 1912"),
        ("Burgess Shale reconstruction.jpg", SCENE, "*Opabinia* poursuivant des *Amiskwia* ; leur lumière est imaginée"),
    ],
    "Hallucigenia": [
        ("NMNH-USNM83935 Hallucigeniasp (cropped).jpg", FOSSIL, "*Hallucigenia sparsa*, spécimen USNM 83935 de la Smithsonian"),
        ("Hallucigenia sparsa 2025.jpg", SCENE, "*Hallucigenia sparsa* sur une éponge"),
        ("20210917 Hallucigenia sparsa interpretations.png", RECONSTRUCTION, "Quatre lectures successives du même animal, de 1977 à 2015"),
        ("HallucigeniaSparsa-ROM-June11-10.jpg", FOSSIL, "*Hallucigenia sparsa*, musée royal de l’Ontario"),
    ],
    "Marrella": [
        ("USNM PAL 57674 Marrella splendens Image 01.jpg", FOSSIL, "*Marrella splendens*, spécimen de référence de l’espèce"),
        ("Marrella.png", RECONSTRUCTION, "*Marrella splendens*"),
        ("Marrella splendens 54.jpg", FOSSIL, "*Marrella splendens*, musée d’histoire naturelle de Maastricht"),
        ("Marella splendens120211.jpg", FOSSIL, "*Marrella splendens*, schistes de Burgess"),
        ("Diorama of the Burgess Shale Biota (Middle Cambrian) - Marrella.jpg", SCENE, "Un groupe de *Marrella splendens*, diorama du musée Carnegie de Pittsburgh"),
    ],
    "Pikaia": [
        ("NMNH-USNMPAL57628Pikaia.jpg", FOSSIL, "*Pikaia gracilens*, spécimen USNM 57628 de la Smithsonian"),
        ("Pikaia.png", SCENE, "*Pikaia gracilens*, d’après l’étude de 2024 qui retourne l’animal"),
        ("202010 Pikaia gracilens.png", RECONSTRUCTION, "*Pikaia gracilens*, selon la lecture antérieure à 2024"),
        ("Pikaia Burgess Muséum Grenoble 03082017.jpg", FOSSIL, "*Pikaia gracilens*, muséum de Grenoble"),
        ("Diorama of the Burgess Shale Biota (Middle Cambrian) - Pikaia, Marpolia, sponge, anomalocaridid.jpg", SCENE, "Deux *Pikaia* devant un radiodonte, diorama du Museum of the Rockies"),
        ("Pikaia in Brine Seep.png", SCENE, "*Pikaia gracilens* fuyant une nappe d’eau très salée, au fond de la mer"),
    ],
    "Olenoides": [
        ("Olenoides superbus, Late Middle Cambrian, Upper Marjum Formation, House Range, Millard County, Utah, USA - Houston Museum of Natural Science - DSC01415.JPG", FOSSIL, "*Olenoides superbus*, Utah"),
        ("USNM PAL 58588b Olenoides serratus Image 7.jpg", FOSSIL, "*Olenoides serratus*, avec ses pattes et ses antennes"),
        ("Olenoides serratus 3d.jpg", RECONSTRUCTION, "*Olenoides serratus*"),
        ("Olenoides serratus oblique with antennas.jpg", FOSSIL, "*Olenoides serratus* en lumière rasante"),
        ("Diorama of the Burgess Shale Biota (Middle Cambrian) - Olenoides trilobites, Choia sponge, annelid worms.jpg", SCENE, "Deux *Olenoides*, une éponge *Choia* et des vers, diorama du musée Carnegie de Pittsburgh"),
    ],
    "Olenellus": [
        ("Olenellus fowleri CRF.jpeg", FOSSIL, "*Olenellus fowleri*, 15 mm, Nevada"),
        ("Olenellus NT small.jpg", RECONSTRUCTION, "*Olenellus thompsoni*"),
        ("Olenellus clarki 37mm CRF.jpeg", FOSSIL, "*Olenellus clarki*, 37 mm, Californie"),
        ("Olenellus nevadensis CRF.jpg", FOSSIL, "*Olenellus nevadensis*, 22 mm, Californie"),
        ("Olenellus chiefensis cephalon CRF.jpg", FOSSIL, "Tête isolée d’*Olenellus chiefensis*, 10 mm, Nevada"),
        ("Evolution in the past (Plate 2) BHL21155337.jpg", SCENE, "La mer cambrienne par Alice Woodward ; *Olenellus* est en bas à droite"),
    ],
    "Paradoxides": [
        ("Paradoxides gracilis fossil at AMNH.jpg", FOSSIL, "*Paradoxides gracilis*, American Museum of Natural History"),
        ("Paradoxididae - Paradoxides carens.JPG", FOSSIL, "*Paradoxides carens*, musée géologique de Bologne"),
        ("Paradoxides gracilis.JPG", FOSSIL, "*Paradoxides gracilis*, musée d’histoire naturelle de Milan"),
        ("Paradoxides paradoxissimus.jpg", FOSSIL, "*Paradoxides paradoxissimus*, spécimen décrit par Linné"),
        ("Evolution in the past (Plate 2) BHL21155337.jpg", SCENE, "La mer cambrienne par Alice Woodward ; *Paradoxides* est en bas à gauche"),
    ],
    "Redlichia": [
        ("Trilobite Redlichia.jpg", FOSSIL, "*Redlichia chinensis*, 7,5 cm"),
        ("Redlichia chinensis 2.jpg", FOSSIL, "*Redlichia chinensis*, 15 mm, Guizhou"),
        ("Redlichia rex.jpg", SCENE, "*Redlichia rex* et, plus petite, *Redlichia takooensis*"),
        ("Redlichia chinensis - National Museum of Nature and Science, Tokyo - DSC07733.JPG", FOSSIL, "*Redlichia chinensis*, musée national de Tokyo"),
    ],
    "Agnostus": [
        ("Agnostus pisiformis Kinnekulle 1 CRF.jpg", FOSSIL, "Boucliers d’*Agnostus pisiformis*, 4 mm au plus, Suède"),
        ("Agnostus pisiformis frontal thorax limbs linedrawing.jpg", RECONSTRUCTION, "*Agnostus pisiformis* enroulé, vu de face"),
        ("Agnostus pisiformis fossil trilobites (Alum Shale Formation, upper Middle Cambrian; Andrarum, Scania, Sweden) 2 (15077350689).jpg", FOSSIL, "Une dalle couverte d’*Agnostus pisiformis*, Scanie"),
        ("Artistic reconstruction of the Cambrian (Drumian) Marjum biota.png", SCENE, "Une mer du Cambrien dans l’Utah ; le numéro 22, minuscule, est *Itagnostus*, un autre agnostide", GROUP),
    ],
    "Blackwelderia": [
        ("BMNH IMG 5534 Blackwelderia sinensis.jpg", FOSSIL, "*Blackwelderia sinensis*, muséum de Pékin"),
        ("Life on the platform margin of the Miaolingian sea, North China.png", SCENE, "Une mer de Chine du Nord vers 504 millions d’années, d’après le gisement de Linyi ; *Blackwelderia* n’y est pas nommé", GROUP),
    ],
    "Naraoia": [
        ("USNM PAL 57687 Naraoia compacta Image 01.jpg", FOSSIL, "*Naraoia compacta*, spécimen de référence de l’espèce"),
        ("Naraoia magna reconstruction.png", RECONSTRUCTION, "*Naraoia magna*"),
        ("USNM PAL 57687 Naraoia compacta Image 04.jpg", FOSSIL, "Le même spécimen, sous un autre éclairage"),
        ("NaraoiaCompacta-ROM-June11-10.jpg", FOSSIL, "*Naraoia compacta*, musée royal de l’Ontario"),
        ("Opabinia v2.png", SCENE, "*Naraoia compacta*, en jaune en haut à droite, près de deux *Opabinia*"),
    ],
    "Haikouichthys": [
        ("Haikouichthys.png", RECONSTRUCTION, "*Haikouichthys ercaicunensis*"),
        ("Haikouichthys-Paleozoological Museum of China.jpg", FOSSIL, "*Haikouichthys ercaicunensis*, musée paléozoologique de Chine"),
        ("Haikouichthys-IVPP.jpg", FOSSIL, "*Haikouichthys ercaicunensis*, autre spécimen du même musée"),
        ("Haikouichthys Frontal.png", RECONSTRUCTION, "*Haikouichthys ercaicunensis*, vu de face"),
        ("Haikouichthys-ercaicunensis-restoration.jpg", SCENE, "*Haikouichthys ercaicunensis* en pleine eau"),
    ],
    "Archaeocyathus": [
        ("Archaeocyatha plates (GeoDIL number - 1681).jpg", FOSSIL, "Archéocyathes, le groupe d’*Archaeocyathus* ; le genre n’est pas précisé", GROUP),
        ("Archaeocyathus atlanticus.jpg", RECONSTRUCTION, "*Archaeocyathus atlanticus* ; les couleurs sont supposées"),
        ("Archaeocyatha Plates (GeoDIL number - 1679).jpg", FOSSIL, "Bloc d’archéocyathes ; le genre n’est pas précisé", GROUP),
        ("Evolution in the past (Plate 2) BHL21155337.jpg", SCENE, "La mer cambrienne par Alice Woodward ; *Archaeocyathus*, à droite, y est pris pour un corail"),
    ],
    "Meganeura": [
        ("Meganeura monyi MNHN R51142 1.jpg", FOSSIL, "*Meganeura monyi*, spécimen de référence de l’espèce, Muséum de Paris"),
        ("Meganeura.png", RECONSTRUCTION, "*Meganeura monyi*"),
        ("Meganeura monyi wings.jpg", FOSSIL, "Détail des ailes de *Meganeura monyi*"),
        ("Brongniart (1894) Meganeura fossil illustrations.jpg", FOSSIL, "Planche de Charles Brongniart, 1894"),
        ("WLA hmns Prehistoric Dragonfly.jpg", SCENE, "*Meganeura* dans la végétation du Carbonifère, musée de Houston"),
    ],
    "Arthropleura": [
        ("Arthropleura Reconstruction.jpg", SCENE, "*Arthropleura* sur une plage de sable"),
        ("Arthropleura armata.jpg", FOSSIL, "*Arthropleura armata*, musée Senckenberg"),
        ("ArthropleuraSide.jpg", RECONSTRUCTION, "*Arthropleura*, vue de côté"),
        ("Arthropleura sp. MNHN.F.SOT002122.jpg", FOSSIL, "Jeune individu de Montceau-les-Mines et son moulage"),
        ("Fossil Footprints Arthropleura - geograph.org.uk - 1994274.jpg", FOSSIL, "Piste attribuée à *Arthropleura*, Écosse"),
        ("Diorama of Puertollano Carboniferous Natural Monument - Museo de la Minería y el Carbonífero - Puertollano 001.jpg", SCENE, "*Arthropleura* laissant sa piste devant des *Calamites*, diorama du musée de Puertollano"),
    ],
    "Lepidodendron": [
        ("Lepidodendron aculeatum life restoration.jpg", RECONSTRUCTION, "Deux hypothèses pour le port de *Lepidodendron aculeatum*"),
        ("Lepidodendron bark, Carboniferous (Pennsylvanian), Lackawanna County, Pennsylvania, USA - Houston Museum of Natural Science - DSC01753.JPG", FOSSIL, "Écorce, Pennsylvanie"),
        ("Lepidodendron aculeatum.jpg", FOSSIL, "Cicatrices des feuilles sur l’écorce de *Lepidodendron aculeatum*"),
        ("Lepidodendron aculeatum crown branches (cropped).jpg", FOSSIL, "Branches de la couronne, quatre mètres de long"),
        ("Lepidodendron leaf.jpg", FOSSIL, "Rameaux feuillés, musée Sedgwick"),
        ("Diorama of a Late Paleozoic forest 2 (45572564842).jpg", SCENE, "Troncs d’une forêt à charbon, sans doute *Sigillaria* et, derrière, *Lepidodendron* ; muséum de Cleveland"),
        ("Растения каменноугольного периода.jpg", SCENE, "Forêt à charbon, gravure ancienne ; la légende nomme *Lepidodendron*, *Calamites* et *Cordaites*"),
    ],
    "Hylonomus": [
        ("Hylonomus lyelli - MUSE (flipped).jpg", RECONSTRUCTION, "*Hylonomus lyelli*, modèle du musée MUSE ; les couleurs sont supposées"),
        ("Type specimen of Hylonomus lyelli.png", FOSSIL, "*Hylonomus lyelli*, spécimen de référence de l’espèce, muséum de Londres"),
        ("Hylonomus BW.jpg", RECONSTRUCTION, "*Hylonomus lyelli*"),
        ("Hylonomus lyelli model.jpg", SCENE, "*Hylonomus lyelli* en sous-bois, modèle du Museum am Löwentor de Stuttgart"),
        ("Dawson 1863 air breathers.png", SCENE, "*Hylonomus* et ses voisins des marais à charbon, dessinés par John William Dawson en 1863"),
    ],
    "Edestus": [
        ("Edestus (8074314212).jpg", FOSSIL, "Rangée de dents, muséum de Vienne"),
        ("Edestus recon.png", RECONSTRUCTION, "*Edestus heinrichi* ; le corps est supposé"),
        ("Edestus mirus Hay.jpg", FOSSIL, "Mâchoires du spécimen nommé *Edestus mirus*, aujourd’hui *Edestus minor*"),
        ("Edestus skull drawing.svg", RECONSTRUCTION, "Crâne d’*Edestus*, de profil et de dessus"),
        ("Edestus.jpg", SCENE, "Plusieurs *Edestus* en pleine eau ; les corps sont supposés"),
    ],
    "Tullimonstrum": [
        ("Tullimonstrum gregarium 343.JPG", FOSSIL, "*Tullimonstrum gregarium*, musée d’histoire naturelle de Milan"),
        ("Tullimonstrum recon.png", RECONSTRUCTION, "*Tullimonstrum gregarium*"),
        ("Tullimonstrum McCoy et al 2016.png", RECONSTRUCTION, "L’animal vu comme un vertébré, d’après l’étude de 2016"),
        ("Tullimonstrum Mikami et al 2023.png", RECONSTRUCTION, "L’animal d’après l’analyse en 3D de 2023"),
        ("Tullimonstrum gregarium 4334.JPG", FOSSIL, "Autre spécimen du musée de Milan"),
        ("Tullimonstrum.png", SCENE, "*Tullimonstrum* nageant près du fond"),
    ],
    "Calamites": [
        ("Calamites stems.JPG", FOSSIL, "Trois tiges de *Calamites*, musée Sedgwick"),
        ("Calamites reconstrucción.png", RECONSTRUCTION, "*Calamites* et le détail de ses feuilles"),
        ("Brackenhall Calamites 034.jpg", FOSSIL, "Tige aplatie, avec ses côtes et ses nœuds"),
        ("Calamites cisti.JPG", FOSSIL, "*Calamites cisti*, musée d’histoire naturelle de Vérone"),
        ("Diorama of Puertollano Carboniferous Natural Monument - Museo de la Minería y el Carbonífero - Puertollano 002.jpg", SCENE, "Forêt de *Calamites* et l’amphibien *Iberospondylus*, diorama du musée de Puertollano"),
        ("Diorama The Palaeobotanical Pompeii - Omphalophloios & Calamites - Museo de la Minería y el Carbonífero - Puertollano 001.jpg", SCENE, "*Calamites*, à droite, et le lycopside *Omphalophloios*, diorama du musée de Puertollano"),
    ],
    "Cordaites": [
        ("Cordaites lungatus JdP.jpg", FOSSIL, "*Cordaites lungatus*, Jardin des Plantes de Paris"),
        ("Cordaites foliatus Commentry.jpg", FOSSIL, "*Cordaites foliatus*, Commentry"),
        ("Creation by Evolution (1928) p166 Cordaites.png", RECONSTRUCTION, "*Cordaites*, dessin de 1928"),
        ("Cordaites leaves.JPG", FOSSIL, "Feuilles de *Cordaites*"),
        ("Evolution in the past BHL20676218.jpg", SCENE, "Paysage du Carbonifère, planche d’un livre de Henry Knipe ; *Cordaites* est à gauche, au bord de l’eau"),
        ("Растения каменноугольного периода.jpg", SCENE, "Forêt à charbon, gravure ancienne ; la légende nomme *Cordaites* parmi les arbres"),
    ],
    "Dimetrodon": [
        ("Dimetrodon incisivum 01.jpg", FOSSIL, "*Dimetrodon incisivum*, muséum de Karlsruhe"),
        ("Dimetrodon grandis.jpg", RECONSTRUCTION, "*Dimetrodon grandis*"),
        ("Dimetrodon grandis Exhibit Museum of Natural History.JPG", FOSSIL, "Crâne de *Dimetrodon grandis*, université du Michigan"),
        ("Dimetrodon milleri (1).jpg", FOSSIL, "*Dimetrodon milleri*, muséum de Harvard"),
        ("Dimetrodon skeleton.JPG", FOSSIL, "Moulage de squelette, Museum of Ancient Life"),
        ("Diorama of a Permian forest floor - Dimetrodon 1 (43884793680).jpg", SCENE, "*Dimetrodon* dans une forêt du Permien, diorama du musée Carnegie de Pittsburgh"),
        ("Dimetr eryopsDB.jpg", SCENE, "*Dimetrodon* face à *Eryops*"),
        ("Dimetrodon8DB.jpg", SCENE, "*Dimetrodon grandis* au lever du soleil"),
    ],
    "Eryops": [
        ("Eryops AMNH.jpg", FOSSIL, "*Eryops megacephalus*, American Museum of Natural History"),
        ("Eryops1DB.jpg", RECONSTRUCTION, "*Eryops megacephalus*"),
        ("Eryops megacephalus Tubingen.JPG", FOSSIL, "Crâne et os isolés, Tübingen"),
        ("Eryops megacephalus (cast) at Göteborgs Naturhistoriska Museum 2355.jpg", FOSSIL, "Moulage de crâne, muséum de Göteborg"),
        ("Diorama of a Permian forest floor - Eryops (45651934102).jpg", SCENE, "*Eryops* sortant de l’eau, diorama du musée Carnegie de Pittsburgh"),
        ("Dimetr eryopsDB.jpg", SCENE, "*Eryops*, à droite, face à *Dimetrodon*"),
    ],
    "Helicoprion": [
        ("Helicoprion tooth whorl.jpg", FOSSIL, "Spirale de dents, Idaho"),
        ("Helicoprion reccon.png", RECONSTRUCTION, "*Helicoprion davisii* ; le corps est supposé"),
        ("Helicoprion skull diagram (NP).png", RECONSTRUCTION, "La spirale dans la mâchoire, selon le scanner de 2013"),
        ("Karpinsky 1899 Helicoprion bessonowi Fig. 73.png", RECONSTRUCTION, "La spirale sur le museau : hypothèse de Karpinsky en 1899, abandonnée depuis"),
        ("Helicoprion ferrieri (fossil shark tooth whorl) (Skinner Ranch Formation, Lower Permian; Dugout Mountain, Brewster County, Texas, USA) 3 (15336310205).jpg", FOSSIL, "Spirale d’*Helicoprion ferrieri*, Texas"),
        ("Helicoprion bessonovi.jpg", SCENE, "*Helicoprion bessonowi* en pleine eau ; le corps est supposé"),
    ],
    "Glossopteris": [
        ("Glossopteris.jpg", FOSSIL, "Feuilles de *Glossopteris*, musée Senckenberg"),
        ("Glossopteris fossil seed fern leaves in claystone (Illawarra Coal Measures, Upper Permian; Dunedoo area, New South Wales, Australia) (15448560516).jpg", FOSSIL, "Feuilles dans l’argilite, Nouvelle-Galles du Sud"),
        ("Glossopteris browniana.JPG", FOSSIL, "*Glossopteris browniana*, zoo Artis d’Amsterdam"),
        ("Glossopteris sp., seed ferns, Permian - Triassic - Houston Museum of Natural Science - DSC01765.JPG", FOSSIL, "Dalle de feuilles, musée de Houston"),
        ("Onder Karoo.png", SCENE, "Forêt de *Glossopteris* au bord d’un lac d’Afrique du Sud, vers 267 millions d’années"),
        ("Thadeosaurus colcanapi (life restoration).jpg", SCENE, "Le reptile *Thadeosaurus* parmi des *Glossopteris*, à Madagascar, à la fin du Permien"),
    ],
    "Mesosaurus": [
        ("Mesosaurus tenuidens (Brazilië-Vroeg Perm) Naturhistorisches Museum Wenen.jpg", FOSSIL, "*Mesosaurus tenuidens*, Brésil, muséum de Vienne"),
        ("MESOSAURUS.png", RECONSTRUCTION, "*Mesosaurus tenuidens*"),
        ("WDC - Mesosaurus tenuidens.jpg", FOSSIL, "Deux squelettes sur une même dalle, Wyoming Dinosaur Center"),
        ("Mesosaurus JWArtwork.png", SCENE, "Deux *Mesosaurus* chassant ; les poissons sont supposés"),
    ],
    "Diplocaulus": [
        ("Diplocaulus skull WMNH.jpg", FOSSIL, "Crâne de *Diplocaulus*, Texas"),
        ("Diplocaulus recon.png", RECONSTRUCTION, "*Diplocaulus* ; les replis de peau autour de la tête sont supposés"),
        ("Diplocaulus magnicornis Exhibit Museum of Natural History.JPG", FOSSIL, "*Diplocaulus magnicornis*, université du Michigan"),
        ("Holly Diplocaulus WMNH 2.jpg", FOSSIL, "Squelette complet dans sa roche, Texas"),
        ("Diplocaulus vale21DB.jpg", SCENE, "*Diplocaulus* dans son milieu"),
    ],
    "Edaphosaurus": [
        ("Edaphosaurus-Field Museum.jpg", FOSSIL, "*Edaphosaurus pogonias*, Field Museum de Chicago"),
        ("Edaphosaurus NT small.jpg", RECONSTRUCTION, "*Edaphosaurus pogonias*"),
        ("Edaphosaurus boanerges AMNH.jpg", FOSSIL, "*Edaphosaurus boanerges*, American Museum of Natural History"),
        ("Edaphosaurus boanerges (fossil reptile) (Nocona Formation, Lower Permian; Archer County, Texas, USA) 1.jpg", FOSSIL, "*Edaphosaurus boanerges*, Texas"),
        ("Edaph boanerg2.jpg", SCENE, "*Edaphosaurus boanerges* au bord de l’eau"),
        ("Edaphosaurus pogonias.jpg", SCENE, "*Edaphosaurus pogonias* en terrain sec"),
    ],
    "Seymouria": [
        ("Seymouria1.jpg", FOSSIL, "*Seymouria baylorensis*, Smithsonian"),
        ("Seymouria2.jpg", RECONSTRUCTION, "*Seymouria baylorensis*"),
        ("Seymouria Tambach Lovers.jpg", FOSSIL, "*Seymouria sanjuanensis*, moulage de deux individus trouvés à Tambach, Allemagne"),
        ("Seymouria baylorensis skel 7.JPG", FOSSIL, "*Seymouria baylorensis*, Muséum de Paris"),
        ("Gfp-seymouria.jpg", SCENE, "*Seymouria* en sous-bois, modèle de musée"),
        ("Seymouria model WMNH.jpg", SCENE, "*Seymouria baylorensis* grandeur nature, Whiteside Museum, Texas"),
    ],
    "Walchia": [
        ("Walchia sp.jpg", FOSSIL, "Rameau de *Walchia*, Smithsonian"),
        ("Walchia piniformis.jpg", FOSSIL, "*Walchia piniformis*, Sarre, Allemagne"),
        ("Walchia schlotheimii 295 maf Lodeve.jpg", FOSSIL, "*Walchia schlotheimii*, Lodève, Hérault"),
        ("Walchia sp 56.JPG", FOSSIL, "Rameaux de *Walchia*, muséum d’Autun"),
        ("Tambach Formation Scene.jpg", SCENE, "Des *Walchia* dans la vallée de Tambach, en Allemagne, à la nuit tombée"),
        ("Ctenorhachis.jpg", SCENE, "Le synapside *Ctenorhachis* derrière des rameaux inspirés de *Walchia*"),
    ],
    "Shenzhousia": [
        ("Meganeura monyi type.jpg", FOSSIL, "*Meganeura monyi*, de la même famille", GROUP),
        ("WLA hmns Prehistoric Dragonfly.jpg", SCENE, "*Meganeura*, de la même famille, dans la végétation du Carbonifère, musée de Houston", GROUP),
    ],
    "Levipustula": [
        ("Dictyoclostus sp. (fossil brachiopod) (Byer Sandstone, Lower Mississippian; Chatham, Ohio, USA) 2.jpg", FOSSIL, "*Dictyoclostus*, un brachiopode du même ordre", GROUP),
        ("Diorama of a Pennsylanian seafloor - productid brachiopod (44728178215).jpg", SCENE, "Un brachiopode du même ordre et ses longues épines, diorama du musée Carnegie de Pittsburgh", GROUP),
    ],
    "Choristites": [
        ("Neospirifer dunbari pedunculate.jpg", FOSSIL, "*Neospirifer dunbari*, un brachiopode du même ordre", GROUP),
        ("Neospirifer dunbari hinge.jpg", FOSSIL, "La même coquille, côté charnière", GROUP),
        ("Diorama of a Permian seafloor - rugose corals, algae, gastropod, richthofenid brachiopods, spiriferid brachiopods (44980642714).jpg", SCENE, "Fond marin du Permien ; parmi les coquilles, des brachiopodes du même ordre, musée Carnegie de Pittsburgh", GROUP),
    ],
    "Cancelloceras": [
        ("Gastrioceras carbonarius.jpg", FOSSIL, "*Gastrioceras carbonarius*, de la même famille", GROUP),
        ("Ammonoid.jpg", SCENE, "Ammonoïdes peints par Heinrich Harder ; le genre n’est pas précisé", GROUP),
    ],
    "Agathiceras": [
        ("Goniatites multiliratus.jpg", FOSSIL, "*Goniatites multiliratus*, un ammonoïde du même ordre", GROUP),
        ("Ammonoid.jpg", SCENE, "Ammonoïdes peints par Heinrich Harder ; le genre n’est pas précisé", GROUP),
    ],
    "Jakutoproductus": [
        ("Dictyoclostus bassi pedunculate valve CRF.jpeg", FOSSIL, "*Dictyoclostus bassi*, un brachiopode du même ordre", GROUP),
        ("Diorama of a Permian seafloor - productid brachiopods, rugose coral, richthofenid brachiopods 2 (43887792690).jpg", SCENE, "Des brachiopodes du même ordre sur un fond marin du Permien, musée Carnegie de Pittsburgh", GROUP),
    ],
    "Bandoproductus": [
        ("Productid Permian Texas.JPG", FOSSIL, "Un brachiopode du même ordre, avec ses épines, Permien du Texas", GROUP),
        ("Diorama of a Permian seafloor - productid brachiopods, rugose coral, richthofenid brachiopods 2 (43887792690).jpg", SCENE, "Des brachiopodes du même ordre, couverts d’épines, musée Carnegie de Pittsburgh", GROUP),
    ],
    "Polythecalis": [
        ("Lithostrotion UMMNH.jpg", FOSSIL, "*Lithostrotion*, un corail colonial du même ordre", GROUP),
        ("Diorama of a Permian seafloor - rugose corals, algae, gastropod, richthofenid brachiopods, spiriferid brachiopods (44980642714).jpg", SCENE, "Coraux rugueux du Permien, musée Carnegie de Pittsburgh ; ils sont solitaires, alors que *Polythecalis* vivait en colonie", GROUP),
    ],
    "Lobatannularia": [
        ("Annularia stellata.jpg", FOSSIL, "*Annularia stellata*, un feuillage de prêle proche", GROUP),
        ("Diorama of a Permian forest - sphenophyte trees (44977848974).jpg", SCENE, "Des prêles géantes dans une forêt du Permien, musée Carnegie de Pittsburgh ; le genre n’est pas précisé", GROUP),
    ],
    "Gangamopteris": [
        ("Onder Karoo.png", SCENE, "Forêt de *Glossopteris*, du même groupe, au bord d’un lac d’Afrique du Sud, vers 267 millions d’années", GROUP),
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
    name = re.sub(r"This file was uploaded.*|https?://\S+|email:\S+| at (English Wikipedia|Russian Wikipedia|en\.wikipedia)|Original uploader was |Creator:| – Talk", "", name)
    name = re.sub(r", modified by.*", " et al.", name)
    name = re.sub(r"(Unknown author)+", "auteur inconnu", name)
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
    # A scene shared by several genera is stored once, under the first of them.
    names = {}
    for genus, _, title, *_ in wanted:
        names.setdefault(title, file_name(genus, title))
    assert len(set(names.values())) == len(names), "two pictures would have the same name"
    missing = [row for row in {row[2]: row for row in wanted}.values() if not (PHOTOS / "small" / names[row[2]]).exists()]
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
            "licence": re.sub("public domain", "domaine public", licence, flags=re.I),
            "licenceUrl": meta.get("LicenseUrl"), "page": i["descriptionurl"],
        })
    kept = set(names.values())
    for f in [*PHOTOS.glob("*.webp"), *(PHOTOS / "small").glob("*.webp")]:
        if f.name not in kept:
            f.unlink()
    (DATA / "pictures.json").write_text(json.dumps(credits, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
