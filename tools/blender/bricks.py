"""Brick set: every item as a glossy, soft-cornered building brick with studs on top (2 x 2 studs
per grid cell), one model per item, told apart by colour. Same rules as toy_kit (92 % fill,
pivot at the bottom centre, 600-1500 triangles, bevels, smooth shading).

  Blender MCP:  import bricks; bricks.build("kit")
  Headless:     Blender -b --factory-startup --python tools/blender/bricks.py -- [--only kit,lid] [--no-render]
                -> assets/3d/brick/<name>.glb and assets/3d/brick/preview/<name>.webp
  In the game the bricks use the same material settings as the toy set (assets/3d/ingame.json).
"""
import json
import os
import sys

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # exec'd through the MCP add-on
    HERE = None
if HERE and HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402
import toy_kit as K  # noqa: E402

BODY_H = 0.5
BODY_BEVEL = 0.12
STUD_R, STUD_H = 0.14, 0.1
PITCH = K.FILL / 2                  # two studs per cell each way, spread over the 92 % body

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
# studs per item -> (sides, bevel segments), so every item lands inside the triangle budget
STUD_RES = {4: (16, 2), 8: (16, 2), 12: (12, 2), 16: (12, 1), 24: (10, 1)}
OUT = os.path.normpath(os.path.join(HERE or ".", "..", "..", "assets", "3d", "brick"))


def stud_grid(cells, z, r=STUD_R, h=STUD_H, res=None):
    """One mesh with every stud: 2 x 2 per cell, centred on the item."""
    nx, ny = cells[0] * 2, cells[1] * 2
    sides, seg = res or STUD_RES[nx * ny]
    pieces = []
    for i in range(nx):
        for j in range(ny):
            x = -cells[0] * K.FILL / 2 + PITCH / 2 + PITCH * i
            y = -cells[1] * K.FILL / 2 + PITCH / 2 + PITCH * j
            bm, _ = K.lathe([(r, z - 0.012), (r, z + h)], sides, center=(x, y), cap_bottom=False)
            K.set_bevel_weight(bm, K.ring_edge(z + h, r, (x, y)))
            pieces.append(bm)
    return K.join(*pieces), seg


def material(spec):
    if spec.get("metal"):
        return K.metal("PJ_Brick_Gold", "#FFC24A", anisotropic=0.3)
    if spec.get("glass"):
        name, hexc = spec["glass"]
        return K.plastic(name, hexc, roughness=0.22, transmission=0.95)
    name, hexc = spec["color"]
    return K.plastic(name, hexc, roughness=0.24)


def build(name, clean=True):
    spec = SPEC[name]
    cells = spec["cells"]
    W, D = cells[0] * K.FILL, cells[1] * K.FILL
    root, coll = K.start_item(name, clean)
    mat = material(spec)
    shape = spec.get("shape", "brick")

    if shape == "brick":
        h = spec.get("height", BODY_H)
        K.add_part(root, coll, "body", K.box(-W / 2, -D / 2, 0, W / 2, D / 2, h), mat, BODY_BEVEL, seg=4, profile=0.6)
        studs, seg = stud_grid(cells, h)
        K.add_part(root, coll, "studs", studs, mat, 0.03, seg=seg, limit="WEIGHT")
        top = h + STUD_H
    elif shape == "bin":
        # open-top brick box: thick rim, four big studs on the floor inside (it takes the clear lid)
        h, rim, floor = BODY_H, 0.17, 0.14
        frame, fo, fi = K.frame(W, D, 0.2, W - 2 * rim, D - 2 * rim, 0.09, 0.0, h, seg=3)
        K.set_bevel_weight(frame, K.loop_at(fo, h), 1.0)
        K.set_bevel_weight(frame, K.loop_at(fi, h), 0.6)
        K.set_bevel_weight(frame, K.loop_at(fo, 0.0), 0.5)
        K.add_part(root, coll, "rim", frame, mat, 0.08, seg=3, limit="WEIGHT")
        K.add_part(root, coll, "floor", K.prism(K.rounded_rect(W - 2 * rim + 0.02, D - 2 * rim + 0.02, 0.1, seg=3), 0.01, floor), mat)
        q = (W - 2 * rim) / 4
        pieces = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                bm, _ = K.lathe([(0.17, floor - 0.012), (0.17, floor + 0.1)], 16, center=(sx * q, sy * q), cap_bottom=False)
                K.set_bevel_weight(bm, K.ring_edge(floor + 0.1, 0.17, (sx * q, sy * q)))
                pieces.append(bm)
        K.add_part(root, coll, "studs", K.join(*pieces), mat, 0.03, seg=2, limit="WEIGHT")
        top = h
    else:  # plate: the clear lid, a thin studded tile
        h = 0.14
        K.add_part(root, coll, "plate", K.box(-W / 2, -D / 2, 0, W / 2, D / 2, h), mat, 0.05, seg=3)
        studs, seg = stud_grid(cells, h)
        K.add_part(root, coll, "studs", studs, mat, 0.03, seg=seg, limit="WEIGHT")
        top = h + STUD_H

    K.studio(cells, top)
    return K.check(root, cells, top)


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
