"""Brick set: every item as a puffy, glossy jelly brick with soft round studs on top (2 x 2 studs
per grid cell), one model per item, told apart by colour.

Look: a pillow-shaped body (domed top, sides that bulge to the 92 % line at mid-height, a wide
5-segment round bevel) and gummy buttons for studs, in a candy-gloss material (low roughness,
strong clear coat, a little subsurface glow). Grid rules are the same as toy_kit (92 % fill,
pivot at the bottom centre, smooth shading); this set has its own material values and its own
triangle budget (TRI_BUDGET), because the round bevels and soft studs need more triangles.

  Blender MCP:  import bricks; bricks.build("kit")      or  bricks.showcase()  (all 11 on a board)
  Headless:     Blender -b --factory-startup --python tools/blender/bricks.py -- [--only kit,lid] [--no-render]
                -> assets/3d/brick/<name>.glb and assets/3d/brick/preview/<name>.webp
  In the game the bricks use the material settings in assets/3d/ingame.json; subsurface does not
  survive glTF / three.js r128, the gloss comes through the clear coat.
"""
import json
import math
import os
import sys

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # exec'd through the MCP add-on
    HERE = None
if HERE and HERE not in sys.path:
    sys.path.insert(0, HERE)

import bmesh  # noqa: E402
import bpy  # noqa: E402
import toy_kit as K  # noqa: E402

# body: a pillow on the 92 % footprint (values for the 0.5 tall body, scaled with height)
BODY_H = 0.5
BEVEL = 0.24             # top and bottom edge rounding as a share of the body height
CORNER = 0.16            # rounding of the four upright corners (seen from above: a rounded rectangle)
BEVEL_SEG = 5
PUFF_TOP = 0.045         # dome rise in the middle of the top face
PUFF_WAIST = 0.018       # top and bottom rims pulled in; mid-height stays on the 92 % line
PUFF_PLAN = 0.02         # corners pulled in a little in plan; the middle of each side stays on the line
# studs: soft jelly buttons
STUD_R, STUD_H = 0.13, 0.095
STUD_ARC = 0.055         # the top is a quarter ellipse starting this far below the stud height...
STUD_DOME = 0.0126       # ...and ending this far above it, so the top bulges like a gum drop
STUD_FLARE = 0.022       # fillet onto the body
STUD_SINK = 0.04         # the fillet's foot sits this deep in the body, so it never floats over the curve
PITCH = K.FILL / 2       # two studs per cell each way, spread over the 92 % body
STUD_SIDES = {4: 14, 8: 12, 12: 12, 16: 10, 24: 10}   # by stud count, to stay in the budget

# candy-gloss jelly (Principled BSDF)
JELLY = {"roughness": 0.15, "coat": 0.9, "coat_roughness": 0.06, "coat_ior": 1.5, "ior": 1.45,
         "subsurface": 0.3, "subsurface_scale": 0.1, "specular": 0.6}

# name: cells, colour (or metal / glass) and shape
SPEC = {
    "perfume":          {"cells": (1, 1), "color": ("PJ_Brick_Pink", "#FF4FA3")},
    "joker":            {"cells": (1, 1), "metal": True},
    "passport":         {"cells": (2, 1), "color": ("PJ_Brick_Blue", "#2A7FF0")},
    "console":          {"cells": (3, 1), "color": ("PJ_Brick_Yellow", "#FFC814")},
    "kit":              {"cells": (2, 2), "color": ("PJ_Brick_Red", "#E8282E")},
    "organizer":        {"cells": (3, 2), "color": ("PJ_Brick_Green", "#1FAE45")},
    "towel":            {"cells": (3, 1), "color": ("PJ_Brick_Purple", "#8E3FF5")},
    "towel-compressed": {"cells": (2, 1), "color": ("PJ_Brick_Purple", "#8E3FF5"), "height": 0.58},
    "jewelry":          {"cells": (2, 2), "color": ("PJ_Brick_Orange", "#FF7A12"), "shape": "bin"},
    "lid":              {"cells": (2, 2), "glass": ("PJ_Brick_Clear", "#BFE6FF"), "shape": "plate"},
    "divider":          {"cells": (1, 1), "color": ("PJ_Brick_Black", "#2B2E36")},
}
LID_ON_BIN = BODY_H      # the lid sits on the bin's rim
OUT = os.path.normpath(os.path.join(HERE or ".", "..", "..", "assets", "3d", "brick"))


def tri_budget(cells):
    """1-cell items keep the toy set's 600-1500; every further cell adds 500 (its 4 studs)."""
    n = cells[0] * cells[1]
    return (600, 1500 + 500 * (n - 1))


# ---------------------------------------------------------------- materials

def _bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def _gloss(m):
    b = _bsdf(m)
    K._set(b, "Coat IOR", JELLY["coat_ior"])
    K._set(b, "Specular IOR Level", JELLY["specular"])
    return b


def jelly(name, hexc):
    """Candy-gloss gummy: low roughness, strong clear coat, a little subsurface glow tinted by
    its own colour, so light softens into the round edges and studs."""
    m = K.material(name, hexc, roughness=JELLY["roughness"], coat=JELLY["coat"],
                   coat_roughness=JELLY["coat_roughness"], ior=JELLY["ior"])
    b = _gloss(m)
    rgb = K.lin(hexc)[:3]
    top = max(rgb) or 1.0
    K._set(b, "Subsurface Weight", JELLY["subsurface"])
    K._set(b, "Subsurface Scale", JELLY["subsurface_scale"])
    K._set(b, "Subsurface Radius", [0.25 + 0.75 * c / top for c in rgb])
    if hasattr(b, "subsurface_method"):
        b.subsurface_method = "RANDOM_WALK"
    return m


def material(spec):
    if spec.get("metal"):     # joker: lacquered gold
        m = K.material("PJ_Brick_Gold", "#FFC24A", metallic=0.90, roughness=0.18, coat=JELLY["coat"],
                       coat_roughness=JELLY["coat_roughness"], anisotropic=0.3)
        _gloss(m)
        return m
    if spec.get("glass"):     # lid: clear candy
        name, hexc = spec["glass"]
        m = K.material(name, hexc, roughness=JELLY["roughness"], coat=JELLY["coat"],
                       coat_roughness=JELLY["coat_roughness"], transmission=0.95)
        _gloss(m)
        return m
    return jelly(*spec["color"])


# ---------------------------------------------------------------- geometry

def _segments(length):
    """Grid segments along one side of the top: even, so a vertex row runs through the middle."""
    return 4 if length < 2 else 6


def pillow(W, D, h, top=PUFF_TOP, waist=PUFF_WAIST, plan=PUFF_PLAN, edge=1.0):
    """W x D x h box (bottom at z = 0) with a quad grid on the top and sides, puffed up: the top
    domes by `top`, the top and bottom rims pull in by `waist` and the corners by `plan`. The
    middle of every side stays on the W x D line, so the footprint is exact. Flat n-gon bottom.
    Bevel weights: 1 on the four upright corners, `edge` on the top and bottom rims (use it with a
    WEIGHT bevel whose width is the corner rounding)."""
    nx, ny, nz = _segments(W), _segments(D), 2
    bm = bmesh.new()
    layer = bm.edges.layers.float.new("bevel_weight_edge")   # first: a new layer drops old references
    V = {}

    def v(i, j, k):
        if (i, j, k) not in V:
            x, y, t = -W / 2 + W * i / nx, -D / 2 + D * j / ny, k / nz
            u, w = x / (W / 2), y / (D / 2)
            pinch = waist * (2 * t - 1) ** 2
            V[i, j, k] = bm.verts.new((x * (1 - (pinch + plan * w * w) / (W / 2)),
                                       y * (1 - (pinch + plan * u * u) / (D / 2)),
                                       h * t + top * (1 - u * u) * (1 - w * w) * t))
        return V[i, j, k]

    for i in range(nx):
        for j in range(ny):
            bm.faces.new((v(i, j, nz), v(i + 1, j, nz), v(i + 1, j + 1, nz), v(i, j + 1, nz)))
    for k in range(nz):
        for i in range(nx):
            bm.faces.new((v(i, 0, k), v(i + 1, 0, k), v(i + 1, 0, k + 1), v(i, 0, k + 1)))
            bm.faces.new((v(i, ny, k), v(i, ny, k + 1), v(i + 1, ny, k + 1), v(i + 1, ny, k)))
        for j in range(ny):
            bm.faces.new((v(nx, j, k), v(nx, j + 1, k), v(nx, j + 1, k + 1), v(nx, j, k + 1)))
            bm.faces.new((v(0, j, k), v(0, j, k + 1), v(0, j + 1, k + 1), v(0, j + 1, k)))
    ring = ([v(i, 0, 0) for i in range(nx)] + [v(nx, j, 0) for j in range(ny)] +
            [v(i, ny, 0) for i in range(nx, 0, -1)] + [v(0, j, 0) for j in range(ny, 0, -1)])
    bm.faces.new(list(reversed(ring)))
    key = {vert: ijk for ijk, vert in V.items()}
    for e in bm.edges:
        (i1, j1, k1), (i2, j2, k2) = key[e.verts[0]], key[e.verts[1]]
        if i1 == i2 in (0, nx) and j1 == j2 in (0, ny):
            e[layer] = 1.0                                     # upright corner
        elif k1 == k2 == 0 or (k1 == k2 == nz and (i1 == i2 in (0, nx) or j1 == j2 in (0, ny))):
            e[layer] = edge                                    # bottom or top rim
    bm.normal_update()
    return bm


def dome_z(x, y, W, D, h, top=PUFF_TOP):
    """Height of the pillow's top at (x, y)."""
    u, w = x / (W / 2), y / (D / 2)
    return h + top * (1 - u * u) * (1 - w * w)


def stud(x, y, zs, sides, r=STUD_R, h=STUD_H, sink=STUD_SINK):
    """A soft jelly button standing on a surface at height zs: a fillet foot, near-straight sides
    and a domed top (a quarter ellipse in 30 degree steps, so every bend stays under the 35 degree
    smoothing angle and the top shades without a ring). Returns (bm, top z)."""
    f, t = STUD_FLARE, zs + h
    a, b, c0 = 0.65 * r, STUD_ARC + STUD_DOME, 0.35 * r
    arc = [(c0 + a * math.cos(math.radians(d)), t - STUD_ARC + b * math.sin(math.radians(d))) for d in (0, 30, 60, 90)]
    profile = [(r + f, zs - sink), (r + f * 0.3, zs + f * 0.35)] + arc
    bm, _ = K.lathe(profile, sides, center=(x, y), cap_bottom=False)
    return bm, t + STUD_DOME


def studs_on_top(cells, W, D, h, top, sink=STUD_SINK):
    """Every stud (2 x 2 per cell) on the domed top, as one mesh. Returns (bm, highest point)."""
    nx, ny = cells[0] * 2, cells[1] * 2
    sides = STUD_SIDES[nx * ny]
    pieces, hi = [], 0.0
    for i in range(nx):
        for j in range(ny):
            x = -cells[0] * K.FILL / 2 + PITCH / 2 + PITCH * i
            y = -cells[1] * K.FILL / 2 + PITCH / 2 + PITCH * j
            bm, z = stud(x, y, dome_z(x, y, W, D, h, top), sides, sink=sink)
            pieces.append(bm)
            hi = max(hi, z)
    return K.join(*pieces), hi


# ---------------------------------------------------------------- items

def build(name, clean=True, studio=True):
    spec = SPEC[name]
    cells = spec["cells"]
    W, D = cells[0] * K.FILL, cells[1] * K.FILL
    root, coll = K.start_item(name, clean)
    mat = material(spec)
    shape = spec.get("shape", "brick")

    if shape == "brick":
        h = spec.get("height", BODY_H)
        K.add_part(root, coll, "body", pillow(W, D, h, edge=BEVEL * h / CORNER), mat, CORNER,
                   seg=BEVEL_SEG, limit="WEIGHT", profile=0.5)
        studs, top = studs_on_top(cells, W, D, h, PUFF_TOP)
        K.add_part(root, coll, "studs", studs, mat)
    elif shape == "bin":
        # open-top brick box: a fat round rim and four big jelly studs on the floor inside
        h, rim, floor = BODY_H, 0.17, 0.14
        frame, fo, fi = K.frame(W, D, 0.27, W - 2 * rim, D - 2 * rim, 0.12, 0.0, h, seg=5)
        K.set_bevel_weight(frame, K.loop_at(fo, h), 1.0)
        K.set_bevel_weight(frame, K.loop_at(fi, h), 0.8)
        K.set_bevel_weight(frame, K.loop_at(fo, 0.0), 0.6)
        K.add_part(root, coll, "rim", frame, mat, 0.085, seg=BEVEL_SEG, limit="WEIGHT", profile=0.5)
        K.add_part(root, coll, "floor", K.prism(K.rounded_rect(W - 2 * rim + 0.02, D - 2 * rim + 0.02, 0.1, seg=3), 0.01, floor), mat)
        q = (W - 2 * rim) / 4
        pieces = [stud(sx * q, sy * q, floor, 16, r=0.17)[0] for sx in (-1, 1) for sy in (-1, 1)]
        K.add_part(root, coll, "studs", K.join(*pieces), mat)
        top = h
    else:  # plate: the clear lid, a thin puffy studded tile
        h = 0.14
        k = h / BODY_H
        K.add_part(root, coll, "plate", pillow(W, D, h, top=0.02, waist=PUFF_WAIST * k, edge=BEVEL * h / CORNER),
                   mat, CORNER, seg=BEVEL_SEG, limit="WEIGHT", profile=0.5)
        studs, top = studs_on_top(cells, W, D, h, 0.02, sink=0.012)
        K.add_part(root, coll, "studs", studs, mat)

    if studio:
        K.studio(cells, top)
        rim_light(cells, top)
    return K.check(root, cells, top + 1e-4, tri_range=tri_budget(cells))


def rim_light(cells, top):
    """A soft back light low behind the item, so the clear coat draws a bright line along the
    round edges (look-dev only, not exported)."""
    k = K._span(cells, top)
    li = bpy.data.lights.new("PJ_Rim_Low", "AREA")
    li.size, li.energy = 1.4 * k, 160 * k * k
    ob = bpy.data.objects.new("PJ_Rim_Low", li)
    ob.location = (-1.9 * k, 2.2 * k, 0.9 * k)
    K.collection(K.STUDIO).objects.link(ob)
    K._aim(ob, (0, 0, top * 0.4))
    return ob


# ---------------------------------------------------------------- all on one board (MCP look-dev)

# (name, first column, first row) on a 7 x 4 board, row 0 at the back
BOARD = [("perfume", 0, 0), ("joker", 1, 0), ("divider", 2, 0), ("passport", 3, 0),
         ("towel-compressed", 5, 0), ("console", 0, 1), ("towel", 3, 1),
         ("kit", 0, 2), ("organizer", 2, 2), ("jewelry", 5, 2)]
BOARD_SIZE = (7, 4)


def showcase():
    """Every brick on a dark 7 x 4 board (the jewelry bin wears the lid), studio lit, viewport
    framed like the game camera. Returns each item's check report."""
    K.clean_scene()
    bw, bh = BOARD_SIZE
    reports = {}
    for name, c0, r0 in BOARD + [("lid", 5, 2)]:
        rep = build(name, clean=False, studio=False)
        cx, cy = SPEC[name]["cells"]
        root = bpy.data.objects[name]
        root.location = (-bw / 2 + c0 + cx / 2, bh / 2 - r0 - cy / 2, LID_ON_BIN if name == "lid" else 0.0)
        reports[name] = {"tris": rep["tris"], "ok": rep["ok"], "problems": rep["problems"]}
    K.studio(BOARD_SIZE, 0.6)
    rim_light(BOARD_SIZE, 0.6)
    board = K.material("PJ_Board", "#20253A", roughness=0.5, coat=0.0)
    K.mesh_object("PJ_Board", K.box(-bw / 2 - 0.15, -bh / 2 - 0.15, -0.06, bw / 2 + 0.15, bh / 2 + 0.15, 0.0002),
                  board, None, K.collection(K.STUDIO))
    K.material("PJ_CellLine", "#3A4266", roughness=0.5, coat=0.0)
    K.frame_viewport(target=(0, 0.1, 0.2), distance=9.6, pitch=50, yaw=-12)
    return reports


def main():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    only = a[a.index("--only") + 1].split(",") if "--only" in a else list(SPEC)
    render = "--no-render" not in a
    os.makedirs(os.path.join(OUT, "preview"), exist_ok=True)
    failed, rows = [], {}
    for name in only:
        rep = build(name)
        rows[name] = {"tris": rep["tris"], "size": rep["size"], "ok": rep["ok"]}
        if not rep["ok"]:
            failed.append(name)
            print(f"PJ_FAIL {name}: {rep['problems']}")
            continue
        K.export_glb(bpy.data.objects[name], os.path.join(OUT, name + ".glb"))
        if render:
            K.preview(os.path.join(OUT, "preview", name + ".webp"), size=512, samples=96)
        print(f"PJ_OK {name} {rep['tris']} tris {rep['size']}")
    print("PJ_SUMMARY " + json.dumps(rows))
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
