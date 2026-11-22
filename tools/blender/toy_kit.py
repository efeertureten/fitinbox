"""Pack Jam "toy glossy" kit: the style rules every 3D item shares.

Rules
  1. No hard 90 degree edge: every part gets a Bevel modifier (main bodies 3-4 segments).
  2. 1 Blender unit = 1 grid cell. Origin at the bottom centre (Z = 0); the item fills 92 %
     of its cell box in X and Y.
  3. Flat colours, no textures. Plastic / acrylic: roughness 0.22-0.30, coat 0.4.
     Metal details: metallic 0.90, roughness 0.18.
  4. 600-1500 triangles per item after modifiers, smooth shading + Smooth by Angle 35 deg.

Runs inside Blender: through the Blender MCP add-on (execute_code) or headless with
`Blender -b --python tools/blender/<item>.py`. Blender's axes: Z up, the item's front faces -Y
(the glTF export turns that into +Z, towards the game camera).
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

FILL = 0.92
SMOOTH_DEG = 35
TRI_RANGE = (600, 1500)
COAT = 0.4
STUDIO = "PJ_Studio"

# How the game (three.js r128) should treat these GLBs so the colours read as designed there.
# glTF has no envMapIntensity and r128 has no real transmission, so these live outside the files;
# export_all.py writes them to assets/3d/ingame.json.
INGAME = {
    "envMapIntensity": {"plastic": 0.45, "metal": 1.1, "glass": 1.3},
    "opacityFromTransmission": 0.65,
    "note": "Materials with transmission > 0: transparent = true, depthWrite = false, "
            "opacity = 1 - opacityFromTransmission * transmission, transmission = 0. "
            "metal = metalness > 0.5, glass = had transmission, plastic = everything else.",
}


# ---------------------------------------------------------------- colours / materials

def lin(hex_rgb):
    """'#RRGGBB' (sRGB) -> linear RGBA, the space Principled BSDF works in."""
    h = hex_rgb.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def _set(node, name, value):
    if name in node.inputs:
        node.inputs[name].default_value = value


def material(name, color, roughness=0.26, metallic=0.0, coat=COAT, coat_roughness=0.05,
             transmission=0.0, ior=1.45, anisotropic=0.0):
    """One Principled BSDF material. Reused by name so items share one palette."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = lin(color)
    _set(b, "Base Color", rgba)
    _set(b, "Metallic", metallic)
    _set(b, "Roughness", roughness)
    _set(b, "IOR", ior)
    _set(b, "Coat Weight", coat)
    _set(b, "Coat Roughness", coat_roughness)
    _set(b, "Transmission Weight", transmission)
    _set(b, "Anisotropic", anisotropic)
    m.diffuse_color = rgba  # solid-view colour
    m.metallic, m.roughness = metallic, roughness
    if transmission and hasattr(m, "surface_render_method"):
        m.surface_render_method = "BLENDED"  # clean see-through in EEVEE (Cycles ignores it)
    return m


def plastic(name, color, roughness=0.26, **kw):
    assert 0.22 <= roughness <= 0.30, "plastic roughness must stay in 0.22-0.30"
    return material(name, color, roughness=roughness, coat=COAT, **kw)


def metal(name, color, **kw):
    return material(name, color, metallic=0.90, roughness=0.18, coat=0.0, **kw)


# ---------------------------------------------------------------- scene

def clean_scene():
    """Empty the scene: objects, meshes, materials, lights, cameras, curves, collections."""
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras,
                 bpy.data.curves, bpy.data.collections):
        for block in list(coll):
            coll.remove(block)
    for img in list(bpy.data.images):
        if img.type != "RENDER_RESULT":
            bpy.data.images.remove(img)


def collection(name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    parent = parent or bpy.context.scene.collection
    if c.name not in parent.children:
        parent.children.link(c)
    return c


def item_root(name, coll):
    """Empty at the item's pivot (bottom centre). Every part is parented to it."""
    root = bpy.data.objects.new(name, None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.25
    coll.objects.link(root)
    return root


def mesh_object(name, bm, mat, root, coll):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in (mat if isinstance(mat, (list, tuple)) else [mat]):
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    ob.parent = root  # origin stays at (0, 0, 0) = item pivot
    for p in me.polygons:
        p.use_smooth = True
    return ob


# ---------------------------------------------------------------- geometry builders (item space)

def box(x0, y0, z0, x1, y1, z1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    s = Matrix.Diagonal(((x1 - x0), (y1 - y0), (z1 - z0), 1.0))
    t = Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    bmesh.ops.transform(bm, matrix=t @ s, verts=bm.verts)
    return bm


def lathe(profile, steps, center=(0.0, 0.0), cap_bottom=True, cap_top=True):
    """Spin a list of (radius, z) points around Z. Returns (bm, rings) so edges can get bevel weights."""
    bm = bmesh.new()
    cx, cy = center
    rings = []
    for r, z in profile:
        ring = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / steps),
                              cy + r * math.sin(2 * math.pi * i / steps), z)) for i in range(steps)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(steps):
            j = (i + 1) % steps
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top:
        bm.faces.new(rings[-1])
    bm.normal_update()
    return bm, rings


def sphere(radius, center, segments=20, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return bm


def rounded_rect(w, h, r, seg=3):
    """2D outline (x, z), counter-clockwise, corners rounded with `seg` segments."""
    pts = []
    corners = ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
               (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270))
    for cx, cz, a0 in corners:
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def set_bevel_weight(bm, pick, value=1.0):
    """Give every edge for which pick(edge) is true a bevel weight (for limit='WEIGHT' bevels).
    The layer is made first: adding it invalidates edge references collected earlier."""
    layer = bm.edges.layers.float.get("bevel_weight_edge") or bm.edges.layers.float.new("bevel_weight_edge")
    for e in bm.edges:
        if pick(e):
            e[layer] = value


def ring_edge(z, r, center=(0.0, 0.0), tol=1e-5):
    """pick() for the circular edge of a lathe at height z and radius r."""
    def pick(e):
        return all(abs(v.co.z - z) < tol and
                   abs(((v.co.x - center[0]) ** 2 + (v.co.y - center[1]) ** 2) ** 0.5 - r) < tol
                   for v in e.verts)
    return pick


def pick_verts(coords, tol=1e-4):
    """pick() for edges whose two ends are both among `coords` (x, y, z)."""
    keys = {tuple(round(c / tol) for c in co) for co in coords}
    def pick(e):
        return all(tuple(round(c / tol) for c in v.co) in keys for v in e.verts)
    return pick


def loop_at(outline, z, offset=(0.0, 0.0)):
    """pick() for the edge loop of a prism outline at height z (e.g. only its top edge)."""
    return pick_verts([(x + offset[0], y + offset[1], z) for x, y in outline])


def prism(outline, z0, z1, cap_bottom=True, cap_top=True):
    """A 2D outline (x, y) extruded from z0 to z1. Concave outlines are fine."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in outline]
    hi = [bm.verts.new((x, y, z1)) for x, y in outline]
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    if cap_bottom:
        bm.faces.new(list(reversed(lo)))
    if cap_top:
        bm.faces.new(hi)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def top_face(bm, z, tol=1e-5):
    """The cap face lying at height z (after prism())."""
    return next(f for f in bm.faces if all(abs(v.co.z - z) < tol for v in f.verts))


def frame(ow, od, orad, iw, idp, irad, z0, z1, seg=4, bottom=True):
    """Rounded-rectangle ring (box rims, lid frames): outer and inner outlines bridged."""
    bm = bmesh.new()
    o, i = rounded_rect(ow, od, orad, seg), rounded_rect(iw, idp, irad, seg)
    o0 = [bm.verts.new((x, y, z0)) for x, y in o]
    o1 = [bm.verts.new((x, y, z1)) for x, y in o]
    i0 = [bm.verts.new((x, y, z0)) for x, y in i]
    i1 = [bm.verts.new((x, y, z1)) for x, y in i]
    n = len(o)
    for k in range(n):
        m = (k + 1) % n
        bm.faces.new((o0[k], o0[m], o1[m], o1[k]))
        bm.faces.new((i1[k], i1[m], i0[m], i0[k]))
        bm.faces.new((o1[k], o1[m], i1[m], i1[k]))
        if bottom:
            bm.faces.new((i0[k], i0[m], o0[m], o0[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm, o, i


def torus(R, r, major=16, minor=8, arc=2 * math.pi):
    """Torus around Z in the XY plane; a partial `arc` gets capped ends."""
    bm = bmesh.new()
    full = abs(arc - 2 * math.pi) < 1e-6
    rings = []
    for k in range(major if full else major + 1):
        a = arc * k / major
        ring = []
        for q in range(minor):
            b = 2 * math.pi * q / minor
            d = R + r * math.cos(b)
            ring.append(bm.verts.new((d * math.cos(a), d * math.sin(a), r * math.sin(b))))
        rings.append(ring)
    for k in range(major):
        a, b = rings[k], rings[(k + 1) % len(rings)]
        for q in range(minor):
            p = (q + 1) % minor
            bm.faces.new((a[q], a[p], b[p], b[q]))
    if not full:
        bm.faces.new(rings[0])
        bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def star_outline(points=5, r_out=0.2, r_in=0.09, rot=90):
    return [((r_out if k % 2 == 0 else r_in) * math.cos(math.radians(rot + 180 * k / points)),
             (r_out if k % 2 == 0 else r_in) * math.sin(math.radians(rot + 180 * k / points)))
            for k in range(2 * points)]


def cross_outline(a, t):
    """Plus sign: arm half-length a, arm half-width t."""
    return [(t, -a), (t, -t), (a, -t), (a, t), (t, t), (t, a),
            (-t, a), (-t, t), (-a, t), (-a, -t), (-t, -t), (-t, -a)]


def circle_outline(r, steps=24):
    return [(r * math.cos(2 * math.pi * k / steps), r * math.sin(2 * math.pi * k / steps)) for k in range(steps)]


def place(bm, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    """Scale, then rotate (XYZ euler, degrees), then move every vertex of bm."""
    from mathutils import Euler
    m = (Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
         @ Matrix.Diagonal((*scale, 1.0)))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm


def join(*bms):
    """Merge several bmeshes into the first one (for one object built from loose pieces)."""
    out = bmesh.new()
    me = bpy.data.meshes.new("_pj_tmp")
    for b in bms:
        b.to_mesh(me)
        out.from_mesh(me)
        b.free()
    bpy.data.meshes.remove(me)
    return out


# ---------------------------------------------------------------- modifiers

def bevel(ob, width, segments=4, limit="ANGLE", angle=30, profile=0.5, name="Bevel"):
    m = ob.modifiers.new(name, "BEVEL")
    m.width = width
    m.segments = segments
    m.limit_method = limit
    m.angle_limit = math.radians(angle)
    m.profile = profile
    m.use_clamp_overlap = True
    m.miter_outer = "MITER_ARC"
    return m


def smooth(ob, deg=SMOOTH_DEG):
    """Shade Smooth + Smooth by Angle (Blender 4.1+ replacement for Auto Smooth), kept last."""
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob],
                                   selected_editable_objects=[ob]):
        bpy.ops.object.shade_auto_smooth(angle=math.radians(deg))


def start_item(name, clean=True):
    """Empty scene (optional) + the item's collection and root empty at the pivot."""
    if clean:
        clean_scene()
    coll = collection(name)
    return item_root(name, coll), coll


def add_part(root, coll, name, bm, mat, bevel_w=None, seg=3, limit="ANGLE", angle=30, profile=0.5):
    """One mesh part: material(s), optional Bevel modifier, smooth shading + Smooth by Angle."""
    ob = mesh_object(f"{root.name}_{name}", bm, mat, root, coll)
    if bevel_w:
        bevel(ob, bevel_w, segments=seg, limit=limit, angle=angle, profile=profile)
    smooth(ob)
    return ob


def tag_faces(bm, index, pick=lambda f: True):
    """Set material_index on the faces pick() accepts (multi-material parts)."""
    for f in bm.faces:
        if pick(f):
            f.material_index = index
    return bm


def palette():
    """Materials every item shares."""
    return {
        "gold": metal("PJ_Gold", "#FFC95C", anisotropic=0.5),
        "silver": metal("PJ_Silver", "#DDE3EE"),
        "white": plastic("PJ_White", "#FFFFFF", roughness=0.24),
        "cream": plastic("PJ_Label_Cream", "#FFF1D9", roughness=0.28),
        "ink": plastic("PJ_Ink", "#262B40", roughness=0.28),
    }


# ---------------------------------------------------------------- checks

def measure(root):
    """Triangles and bounds of the evaluated (modifiers applied) item, in item space."""
    dg = bpy.context.evaluated_depsgraph_get()
    tris, parts = 0, {}
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in root.children_recursive:
        if ob.type != "MESH":
            continue
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        parts[ob.name] = len(me.loop_triangles)
        tris += len(me.loop_triangles)
        mw = root.matrix_world.inverted() @ ob.matrix_world
        for v in me.vertices:
            w = mw @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
        ev.to_mesh_clear()
    size = hi - lo
    return {"tris": tris, "parts": parts,
            "size": [round(c, 4) for c in size],
            "min": [round(c, 4) for c in lo], "max": [round(c, 4) for c in hi],
            "center_xy": [round((lo.x + hi.x) / 2, 4), round((lo.y + hi.y) / 2, 4)]}


def check(root, cells_xy, height, tol=0.003, tri_range=TRI_RANGE):
    m = measure(root)
    want_x, want_y = cells_xy[0] * FILL, cells_xy[1] * FILL
    problems = []
    if abs(m["size"][0] - want_x) > tol or abs(m["size"][1] - want_y) > tol:
        problems.append(f"XY {m['size'][:2]} != {want_x:.3f} x {want_y:.3f} (92%)")
    if abs(m["min"][2]) > 1e-4:
        problems.append(f"bottom at Z={m['min'][2]}, should be 0")
    if m["size"][2] > height + tol:
        problems.append(f"height {m['size'][2]} > {height}")
    if max(map(abs, m["center_xy"])) > tol:
        problems.append(f"XY centre {m['center_xy']} is off the pivot")
    if not tri_range[0] <= m["tris"] <= tri_range[1]:
        problems.append(f"{m['tris']} triangles, outside {tri_range}")
    m["name"] = root.name
    m["ok"] = not problems
    m["problems"] = problems
    return m


# ---------------------------------------------------------------- look-dev studio (not exported)

def _aim(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def _span(cells, height):
    """How much bigger than the 1x1x1.1 perfume the item is (for framing)."""
    w, d = cells[0] * FILL, cells[1] * FILL
    return math.sqrt(w * w + d * d + height * height) / math.sqrt(2 * FILL * FILL + 1.1 * 1.1)


def studio(cells=(1, 1), height=1.1):
    """Soft lavender studio sized to the item: world, 3 area lights, a 3/4 camera, a ground
    for contact shadows and the outline of every grid cell the item covers."""
    scene = bpy.context.scene
    coll = collection(STUDIO)
    k = _span(cells, height)
    target = (0, 0, height * 0.45)
    world = bpy.data.worlds.get(STUDIO) or bpy.data.worlds.new(STUDIO)
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = lin("#E9E2F7")
    bg.inputs["Strength"].default_value = 0.85
    scene.world = world

    def area(name, loc, size, energy, color="#FFFFFF"):
        li = bpy.data.lights.new(name, "AREA")
        li.size, li.energy, li.color = size * k, energy * k * k, lin(color)[:3]
        ob = bpy.data.objects.new(name, li)
        ob.location = [c * k for c in loc]
        coll.objects.link(ob)
        _aim(ob, target)
        return ob

    area("PJ_Key", (-1.7, -2.1, 2.7), 1.6, 260, "#FFF6EE")
    area("PJ_Fill", (2.3, -1.3, 1.3), 2.2, 90, "#EEF0FF")
    area("PJ_Rim", (0.9, 2.3, 2.4), 1.2, 220)

    cam = bpy.data.objects.new("PJ_Cam", bpy.data.cameras.new("PJ_Cam"))
    cam.data.lens = 60
    cam.location = (-1.55 * k, -2.55 * k, 2.6 * k)   # ~40 deg up, close to the game camera
    coll.objects.link(cam)
    _aim(cam, target)
    scene.camera = cam

    gm = material("PJ_Ground", "#E9E2F7", roughness=0.6, coat=0.0)
    ground = mesh_object("PJ_Ground", box(-30, -30, -0.02, 30, 30, 0), gm, None, coll)
    ground.hide_set(True)  # keeps the viewport grid visible; still renders

    # Outline of every grid cell the item covers, so the 92 % breathing room shows in shots.
    cm = material("PJ_CellLine", "#7B61B8", roughness=0.5, coat=0.0)
    lines = []
    for cx in range(cells[0]):
        for cy in range(cells[1]):
            ox, oy = cx - (cells[0] - 1) / 2, cy - (cells[1] - 1) / 2
            ring, _, _ = frame(1.012, 1.012, 0.0001, 0.988, 0.988, 0.0001, 0.0, 0.001, seg=1, bottom=False)
            lines.append(place(ring, (ox, oy, 0.0005)))
    mesh_object("PJ_Cell", join(*lines), cm, None, coll)

    scene.render.engine = "BLENDER_EEVEE"
    if hasattr(scene, "eevee"):
        for attr, val in (("use_raytracing", True), ("taa_samples", 64), ("taa_render_samples", 128)):
            if hasattr(scene.eevee, attr):
                setattr(scene.eevee, attr, val)
    vs = scene.view_settings
    for name in ("Khronos PBR Neutral", "AgX", "Standard"):
        try:
            vs.view_transform = name
            break
        except TypeError:
            continue
    return coll


def frame_item(cells=(1, 1), height=1.1, **kw):
    """3/4 viewport shot sized to the item."""
    k = _span(cells, height)
    frame_viewport(target=(0, 0, height * 0.44), distance=2.5 * k, **kw)


def frame_viewport(target=(0, 0, 0.48), distance=2.5, pitch=52, yaw=-28, shading="RENDERED", ortho=False):
    """Point every 3D viewport at the item (3/4 view) with the floor grid visible."""
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type != "VIEW_3D":
                continue
            sp = area.spaces.active
            sp.shading.type = shading
            sp.overlay.show_floor = True
            sp.overlay.show_stats = True
            sp.overlay.show_extras = False   # no camera / light gizmos over the item
            sp.overlay.show_cursor = False
            sp.lens = 50
            r3 = sp.region_3d
            r3.view_perspective = "ORTHO" if ortho else "PERSP"
            r3.view_location = target
            r3.view_distance = distance
            from mathutils import Euler
            r3.view_rotation = Euler((math.radians(pitch), 0, math.radians(yaw))).to_quaternion()
            area.tag_redraw()


# ---------------------------------------------------------------- export

def export_glb(root, path):
    """GLB with modifiers applied and +Y up. Exports the item root and its parts only."""
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [root, *root.children_recursive]:
        ob.hide_set(False)
        ob.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_materials="EXPORT",
                              export_normals=True, export_texcoords=False, export_cameras=False,
                              export_lights=False, export_extras=False)
    return path


# ---------------------------------------------------------------- command line

def preview(path, size=1024, samples=128):
    """Cycles still from the studio camera (GPU when there is one). Background runs only:
    the device choice is not saved because these runs use --factory-startup."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # no Metal: CPU is fine, just slower
        print("PJ: GPU off:", e)
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.transmission_bounces = 12
    sc.cycles.max_bounces = 16
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    fmt = sc.render.image_settings
    if path.lower().endswith(".webp"):
        fmt.file_format, fmt.quality = "WEBP", 90
    else:
        fmt.file_format = "PNG"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    sc.render.engine = "BLENDER_EEVEE"


def main(build):
    """`Blender -b --factory-startup --python tools/blender/<item>.py -- [--save x.blend]
    [--export x.glb] [--render x.png]`"""
    import json
    import os
    import sys
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {a[i]: a[i + 1] for i in range(0, len(a) - 1, 2)}
    report = build()
    print("PJ_REPORT " + json.dumps(report))
    root = bpy.data.objects[report["name"]]
    if "--save" in opts:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opts["--save"]))
    if "--export" in opts:
        export_glb(root, os.path.abspath(opts["--export"]))
    if "--render" in opts:
        preview(os.path.abspath(opts["--render"]))
    return report
