"""Step 3 - build, shade and bake one Earth in Blender, then export it as GLB.

usage: blender -b --factory-startup -P blender_earth.py -- <era id>

  Earth_sculpt  6.3 M quads, true PaleoDEM relief (vertically exaggerated)
  Sculpt patch  one face at full texture resolution plus a small rim; textures are baked one face at a time,
                because baking the whole atlas at once needs over 20 GB of memory
  Earth         the web mesh; receives the normals baked from the sculpt
  Ocean         sea-level sphere, for looking at the .blend only (the app shades its own water)

The surface colour is a regular node material ("Paleo surface"), so the look can be
edited by hand in build/<era>/earth.blend and re-baked.
"""
import json
import pathlib
import sys
import time

import bpy
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cubesphere as cs  # noqa: E402

ERA = sys.argv[sys.argv.index("--") + 1]
CFG = json.loads((HERE / "eras.json").read_text())
OUT = HERE / "build" / ERA
SIZE, GUTTER = CFG["atlas"]["face"], CFG["atlas"]["gutter"]
SCALE = CFG["reliefExaggeration"] / (CFG["radiusKm"] * 1000)
SCULPT_SUBDIV, PATCH_SUBDIV, WEB_SUBDIV = 1024, 2016, 256
RIM = 18  # extra quads around a sculpt patch: enough to cover the atlas gutter
T0 = time.time()


def log(msg):
    print(f"[{ERA} {time.time() - T0:5.0f}s] {msg}", flush=True)


# ---------------------------------------------------------------- geometry
def bilinear(atlas, u, v):
    h, w = atlas.shape
    x, y = u * w - 0.5, v * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    return (atlas[y0, x0] * (1 - fx) + atlas[y0, x1] * fx) * (1 - fy) + (
        atlas[y1, x0] * (1 - fx) + atlas[y1, x1] * fx
    ) * fy


def build_mesh(name, pos, loops, uv_layers):
    """Smooth quad mesh from vertex positions, 4 vertex indices per quad and per-corner UV layers."""
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(pos))
    me.vertices.foreach_set("co", pos.astype(np.float32).ravel())
    me.loops.add(len(loops))
    me.loops.foreach_set("vertex_index", loops.astype(np.int32))
    me.polygons.add(len(loops) // 4)
    me.polygons.foreach_set("loop_start", np.arange(0, len(loops), 4, dtype=np.int32))
    me.update(calc_edges=True)
    for layer, uv in uv_layers.items():
        me.uv_layers.new(name=layer).data.foreach_set("uv", uv.astype(np.float32).ravel())
    me.shade_smooth()
    if me.validate():
        raise RuntimeError(f"{name}: invalid topology")
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def grid_quads(n):
    i = np.arange((n + 1) ** 2).reshape(n + 1, n + 1)
    return np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)


def sculpt_patch(face, height):
    """One face of the sculpt, extended by RIM quads so that it covers its whole atlas cell."""
    g = np.arange(-RIM, PATCH_SUBDIV + RIM + 1) / PATCH_SUBDIV
    s, t = np.meshgrid(g, g)
    k = 1 - 2 * GUTTER / SIZE
    u, v = GUTTER / SIZE + s * k, GUTTER / SIZE + t * k
    # The rim reaches a texel or two past the cell: hold the edge value there.
    r = 1 + bilinear(height, np.clip(u, 0.5 / SIZE, 1 - 0.5 / SIZE), np.clip(v, 0.5 / SIZE, 1 - 0.5 / SIZE)) * SCALE
    pos = (cs.directions(face, s, t) * r[..., None]).reshape(-1, 3)
    loops = grid_quads(len(g) - 1).ravel()
    return build_mesh("Sculpt patch", pos, loops, {"UVMap": np.stack([u, v], -1).reshape(-1, 2)[loops]})


def cube_sphere(name, n, height):
    """Displaced cube-sphere with welded seams, so normals are continuous everywhere."""
    pos, uvs, quads = [], [], []
    g = np.linspace(0, 1, n + 1)
    s, t = np.meshgrid(g, g)
    q = grid_quads(n)
    for f in range(6):
        d = cs.directions(f, s, t)
        u, v = cs.atlas_uv(f, s, t, SIZE, GUTTER)
        r = 1 + (0 if height is None else bilinear(height, u, v)[..., None] * SCALE)
        pos.append((d * r).reshape(-1, 3))
        uvs.append(np.stack([u, v], -1).reshape(-1, 2))
        quads.append(q + f * (n + 1) ** 2)
    pos, uvs, quads = np.concatenate(pos), np.concatenate(uvs), np.concatenate(quads)

    # Weld: border vertices of neighbouring faces share a direction.
    border = np.zeros((n + 1, n + 1), bool)
    border[[0, -1], :] = border[:, [0, -1]] = True
    idx = np.flatnonzero(np.tile(border.ravel(), 6))
    unit = pos[idx] / np.linalg.norm(pos[idx], axis=1, keepdims=True)
    _, first, inv = np.unique(np.round(unit * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    remap = np.arange(len(pos))
    remap[idx] = idx[first][inv.ravel()]
    keep = np.unique(remap)
    compact = np.zeros(len(pos), np.int64)
    compact[keep] = np.arange(len(keep))
    loops = compact[remap[quads]].ravel()

    ob = build_mesh(name, pos[keep], loops, {"UVMap": uvs[quads.ravel()]})
    log(f"{name}: {len(keep):,} vertices, {len(quads):,} quads")
    return ob


# ---------------------------------------------------------------- images
def data_image(name, channels):
    h, w = channels[0].shape
    img = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True, is_data=True)
    px = np.ones((h, w, 4), np.float32)
    for k, c in enumerate(channels):
        px[..., k] = c
    img.pixels.foreach_set(px.ravel())
    img.update()
    return img


def bake_image(name, w, h, data):
    return bpy.data.images.new(name, w, h, alpha=False, float_buffer=False, is_data=data)


# ---------------------------------------------------------------- shading
def srgb(hexa):
    c = np.array([int(hexa[i : i + 2], 16) / 255 for i in (1, 3, 5)])
    return (*np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4), 1.0)


class Nodes:
    """Tiny helper that keeps the node graph readable as expressions."""

    def __init__(self, mat):
        self.t = mat.node_tree
        self.t.nodes.clear()

    def add(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.t.links.new(value, socket)
        else:
            socket.default_value = value

    def ramp(self, x, a, b):
        n = self.add("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for k, v in (("Value", x), ("From Min", a), ("From Max", b)):
            self.put(n.inputs[k], v)
        return n.outputs["Result"]

    def math(self, op, a, b):
        n = self.add("ShaderNodeMath", operation=op)
        self.put(n.inputs[0], a)
        self.put(n.inputs[1], b)
        return n.outputs[0]

    def mix(self, fac, a, b, mode="MIX"):
        n = self.add("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        self.put(n.inputs["Factor"], fac)
        sock = [s for s in n.inputs if s.type == "RGBA"]
        self.put(sock[0], srgb(a) if isinstance(a, str) else a)
        self.put(sock[1], srgb(b) if isinstance(b, str) else b)
        return next(s for s in n.outputs if s.type == "RGBA")

    def noise(self, scale, detail=8.0, rough=0.6):
        n = self.add("ShaderNodeTexNoise")
        self.put(n.inputs["Vector"], self.pos)
        self.put(n.inputs["Scale"], scale)
        self.put(n.inputs["Detail"], detail)
        self.put(n.inputs["Roughness"], rough)
        return n.outputs[0]

    def image(self, img, linear=True):
        n = self.add("ShaderNodeTexImage", image=img, extension="EXTEND")
        n.interpolation = "Linear" if linear else "Closest"
        return n


def surface_material(img_a, img_b, img_c):
    mat = bpy.data.materials.new("Paleo surface")
    mat.use_nodes = True
    n = Nodes(mat)
    n.pos = n.add("ShaderNodeNewGeometry").outputs["Position"]
    a, b, c = n.image(img_a), n.image(img_b), n.image(img_c)
    sa, sb = n.add("ShaderNodeSeparateColor"), n.add("ShaderNodeSeparateColor")
    n.put(sa.inputs[0], a.outputs["Color"])
    n.put(sb.inputs[0], b.outputs["Color"])
    h_km, veg, rain = sa.outputs  # km, 0-1, m/yr
    temp, ice, seaice = sb.outputs  # degC / 50, 0-1, 0-1
    sc = n.add("ShaderNodeSeparateColor")
    n.put(sc.inputs[0], c.outputs["Color"])
    cut = sc.outputs[0]  # valley floor -1, crest +1

    big, mid = n.noise(3.2, 7.0, 0.58), n.noise(11.0, 9.0, 0.62)
    small, fine = n.noise(38.0, 9.0, 0.68), n.noise(150.0, 6.0, 0.7)
    wet = n.math("ADD", rain, n.math("MULTIPLY", n.math("SUBTRACT", mid, 0.5), 0.9))
    crest, floor_ = n.ramp(cut, 0.05, 0.75), n.ramp(cut, -0.05, -0.65)

    # Bare ground. Dry: pale sand, ochre and rust provinces. Hot and wet: laterite. Cold: grey-brown.
    sand = n.mix(n.ramp(big, 0.38, 0.60), "#cfae7d", "#b07a47")
    sand = n.mix(n.math("MULTIPLY", n.ramp(mid, 0.50, 0.68), 0.75), sand, "#8c5636")
    sand = n.mix(n.math("MULTIPLY", n.ramp(small, 0.52, 0.72), 0.55), sand, "#d9c39a")
    humid = n.mix(n.ramp(temp, 0.24, 0.48), "#74685a", n.mix(n.ramp(mid, 0.4, 0.6), "#7c4c33", "#94694a"))
    ground = n.mix(n.ramp(wet, 0.25, 1.35), sand, humid)
    cold = n.mix(n.ramp(mid, 0.38, 0.62), "#6d675e", "#8c8171")
    ground = n.mix(n.ramp(temp, 0.18, -0.10), ground, cold)
    # Water sorts the ground: bedrock on the crests, pale sediment on the valley floors.
    ground = n.mix(n.math("MULTIPLY", crest, 0.60), ground, n.mix(n.ramp(mid, 0.4, 0.6), "#4f3f33", "#6a5344"))
    ground = n.mix(n.math("MULTIPLY", floor_, 0.45), ground, "#d3bd95")
    peaks = n.mix(n.ramp(small, 0.38, 0.62), "#544a42", "#8b7e71")
    ground = n.mix(n.math("MULTIPLY", n.ramp(h_km, 1.0, 2.6), 0.8), ground, peaks)

    # Plant cover: open and tawny first, closed dark forest only at high productivity.
    open_veg = n.mix(n.ramp(temp, 0.15, 0.45), "#6d6946", "#86783f")
    wood = n.mix(n.ramp(mid, 0.38, 0.62), "#4c5a2b", "#5e6434")
    forest = n.mix(n.ramp(small, 0.34, 0.66), "#1b3016", "#30481f")
    forest = n.mix(n.math("MULTIPLY", n.ramp(mid, 0.50, 0.70), 0.55), forest, "#42562a")
    plants = n.mix(n.ramp(veg, 0.18, 0.50), open_veg, wood)
    plants = n.mix(n.ramp(veg, 0.50, 0.88), plants, forest)
    plants = n.mix(n.math("MULTIPLY", floor_, 0.45), plants, "#20381a")  # denser along the valleys
    plants = n.mix(n.math("MULTIPLY", crest, 0.30), plants, "#6b6a42")
    plants = n.mix(n.math("MULTIPLY", n.ramp(h_km, 1.1, 3.0), 0.85), plants, n.mix(n.ramp(small, 0.4, 0.6), "#4c4e33", "#6f6a54"))
    land = n.mix(n.ramp(veg, 0.03, 0.40), ground, plants)

    # Sea floor, seen through shallow water or when the oceans are drained.
    floor = n.mix(n.ramp(h_km, -3.2, -0.15), "#4d5052", n.mix(n.ramp(mid, 0.4, 0.6), "#9a8c6e", "#b3a585"))
    surf = n.mix(n.ramp(h_km, -0.055, -0.012), floor, land)
    tone = n.ramp(fine, 0.2, 0.8)
    surf = n.mix(0.38, surf, n.mix(tone, "#6d6d6d", "#ffffff"), "MULTIPLY")
    surf = n.mix(ice, surf, n.mix(tone, "#d3dde3", "#f4f7f8"))
    surf = n.mix(n.math("MULTIPLY", seaice, 0.94), surf, n.mix(tone, "#b9ccd6", "#e6eef1"))

    bsdf = n.add("ShaderNodeBsdfPrincipled")
    n.put(bsdf.inputs["Base Color"], surf)
    n.put(bsdf.inputs["Roughness"], 0.92)
    # Emission is only a way to read the colour: without this, Cycles builds a light from every triangle.
    mat.cycles.emission_sampling = "NONE"
    emit = n.add("ShaderNodeEmission", name="Bake colour")
    n.put(emit.inputs["Color"], surf)
    out = n.add("ShaderNodeOutputMaterial")
    n.put(out.inputs["Surface"], bsdf.outputs[0])
    return mat, n, emit, bsdf, out, (a, b, c)


def web_material(albedo, normal):
    mat = bpy.data.materials.new("Earth web")
    mat.use_nodes = True
    n = Nodes(mat)
    col, nor = n.image(albedo), n.image(normal)
    nm = n.add("ShaderNodeNormalMap", uv_map="UVMap")
    n.put(nm.inputs["Color"], nor.outputs["Color"])
    bsdf = n.add("ShaderNodeBsdfPrincipled")
    n.put(bsdf.inputs["Base Color"], col.outputs["Color"])
    n.put(bsdf.inputs["Normal"], nm.outputs["Normal"])
    n.put(bsdf.inputs["Roughness"], 0.92)
    n.put(n.add("ShaderNodeOutputMaterial").inputs["Surface"], bsdf.outputs[0])
    return mat


# ---------------------------------------------------------------- main
def use_gpu(scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        found = [d for d in prefs.devices if d.type == kind]
        if found:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            return kind
    return "CPU"


def bake(target_mat, image, active, sources=(), **kw):
    """Bake into `image` through a temporary active texture node of the target material."""
    tree = target_mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    for x in tree.nodes:
        x.select = False
    node.select = True
    tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    for o in (*sources, active):
        o.select_set(True)
    bpy.context.view_layer.objects.active = active
    bpy.ops.object.bake(margin=0, use_clear=True, **kw)
    tree.nodes.remove(node)


def pixels(img):
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def save(img, path):
    img.filepath_raw, img.file_format = str(path), "PNG"
    img.save()


def bake_faces(scene, f, data_images, web, webmat, albedo, normal, mat, n, emit, bsdf, out, data_nodes):
    """Fill the `albedo` and `normal` atlases, one cube face at a time."""
    colour = np.ones((SIZE * 2, SIZE * 3, 4), np.float32)
    normals = np.ones_like(colour)
    uv = np.empty(len(web.data.loops) * 2, np.float32)
    web.data.uv_layers["UVMap"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2) * (3, 2)
    # Same UVs moved so that the current atlas cell fills the image; the other faces fall outside it.
    web.data.uv_layers.new(name="Bake")
    for face in range(6):
        row, col = face // 3, face % 3
        at = np.s_[row * SIZE : (row + 1) * SIZE, col * SIZE : (col + 1) * SIZE]
        patch = sculpt_patch(face, f["height"][at])
        patch.data.materials.append(mat)
        maps = data_images(at)
        for node, img in zip(data_nodes, maps):
            node.image = img
        cell_colour = bake_image("cell colour", SIZE, SIZE, False)
        cell_normal = bake_image("cell normal", SIZE, SIZE, True)

        scene.cycles.samples = 2
        n.put(out.inputs["Surface"], emit.outputs[0])
        web.hide_render = True
        bake(mat, cell_colour, patch, type="EMIT")
        web.hide_render = False
        n.put(out.inputs["Surface"], bsdf.outputs[0])

        web.data.uv_layers["Bake"].data.foreach_set("uv", (uv - (col, row)).astype(np.float32).ravel())
        scene.cycles.samples = 1
        bake(webmat, cell_normal, web, (patch,), type="NORMAL", normal_space="TANGENT", uv_layer="Bake",
             use_selected_to_active=True, cage_extrusion=0.02, max_ray_distance=0.06)

        # Darker valleys, lighter crests. Computed from the relief: slopes this gentle make
        # Cycles' own occlusion bake hit the surface it starts from.
        colour[at][..., :3] = np.clip(pixels(cell_colour)[..., :3] * f["cavity"][at][..., None], 0, 1)
        normals[at] = pixels(cell_normal)
        for img in (*maps, cell_colour, cell_normal):
            bpy.data.images.remove(img)
        bpy.data.meshes.remove(patch.data)
        log(f"face {face + 1}/6 baked")

    web.data.uv_layers.remove(web.data.uv_layers["Bake"])
    cs.fill_gutters(normals, SIZE, GUTTER)
    for img, px in ((albedo, colour), (normal, normals)):
        img.pixels.foreach_set(px.ravel())
        img.update()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    scene = bpy.context.scene
    log(f"device: {use_gpu(scene)}")
    f = {k: np.load(OUT / f"{k}.npy", mmap_mode="r")
         for k in ("height", "veg", "rain", "temp", "ice", "seaice", "base", "cavity", "cut")}

    def data_images(at):
        g = {k: v[at] for k, v in f.items()}
        return (data_image("height_plants_rain", (g["base"] / 1000, g["veg"], g["rain"] / 1000)),
                data_image("temperature_ice", (g["temp"] / 50, g["ice"], g["seaice"])),
                data_image("valleys_crests", (g["cut"],)))

    web = cube_sphere("Earth", WEB_SUBDIV, f["height"])
    w, h = SIZE * 3, SIZE * 2
    albedo = bake_image("albedo", w, h, False)
    normal = bake_image("normal", w, h, True)
    webmat = web_material(albedo, normal)
    web.data.materials.append(webmat)
    mat, n, emit, bsdf, out, data_nodes = surface_material(None, None, None)
    bake_faces(scene, f, data_images, web, webmat, albedo, normal, mat, n, emit, bsdf, out, data_nodes)
    save(albedo, OUT / "albedo.png")
    save(normal, OUT / "normal.png")

    sculpt = cube_sphere("Earth_sculpt", SCULPT_SUBDIV, f["height"])
    sculpt.data.materials.append(mat)
    for node, img in zip(data_nodes, data_images(slice(None))):
        node.image = img

    # Small look-dev render straight from Blender, as a reference for the web version.
    ocean = cube_sphere("Ocean", 96, None)
    omat = bpy.data.materials.new("Ocean")
    omat.use_nodes = True
    p = omat.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = srgb("#0c2f4a")
    p.inputs["Roughness"].default_value = 0.25
    ocean.data.materials.append(omat)
    web.hide_render = True
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (0.9, 0.0, 0.7)
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    cam.data.lens = 60
    cam.location = (3.9, -0.6, 0.9)
    cam.rotation_euler = (-cam.location).to_track_quat("-Z", "Y").to_euler()
    for o in (sun, cam):
        scene.collection.objects.link(o)
    scene.camera = cam
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("World")
    scene.render.resolution_x = scene.render.resolution_y = 1000
    scene.cycles.samples = 48
    scene.render.filepath = str(OUT / "preview.png")
    bpy.ops.render.render(write_still=True)
    log("preview rendered")

    # Export the web mesh alone; textures are converted to WebP in the next step.
    bpy.ops.object.select_all(action="DESELECT")
    web.hide_render = False
    web.select_set(True)
    bpy.context.view_layer.objects.active = web
    bpy.ops.export_scene.gltf(filepath=str(OUT / "earth_raw.glb"), export_format="GLB", use_selection=True,
                              export_yup=True, export_image_format="AUTO", export_animations=False)
    web.hide_render = True
    web.hide_viewport = True
    for img in (albedo, normal, *(node.image for node in data_nodes)):
        img.pack()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "earth.blend"), compress=True)
    log("done")


main()
