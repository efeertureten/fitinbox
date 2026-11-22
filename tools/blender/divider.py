"""Fixed divider (divider), grid 1 x 1.

A two-step slate block that cannot move: yellow / black hazard stripes on a plate on top and a
gold padlock with a silver shackle.
  Blender MCP:  import divider; divider.build()
  Headless:     Blender -b --factory-startup --python tools/blender/divider.py -- --export x.glb
"""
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
from mathutils import Vector  # noqa: E402
import toy_kit as K  # noqa: E402

NAME = "divider"
CELLS = (1, 1)
HEIGHT = 0.46                  # block with the hazard plate
TOTAL_H = 0.74                 # with the padlock
W = K.FILL                     # 0.92
TIER_Z = 0.22


def hazard_plate(size, z0, z1, stripe=0.105):
    """Rounded plate cut into diagonal bands; odd bands get material 1 (black)."""
    out = K.rounded_rect(size, size, 0.09, seg=3)
    bm = K.prism(out, z0, z1)
    K.set_bevel_weight(bm, K.loop_at(out, z1))
    n = Vector((1, 1, 0)).normalized()
    reach = size / 2 * math.sqrt(2)
    k = -int(reach / stripe) - 1
    while (k + 0.5) * stripe < reach:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=n * ((k + 0.5) * stripe), plane_no=n)
        k += 1
    K.tag_faces(bm, 1, lambda f: math.floor(f.calc_center_median().dot(n) / stripe + 0.5) % 2 == 1)
    return bm


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    slate = K.plastic("PJ_Slate", "#3E4960", roughness=0.28)
    slate_top = K.plastic("PJ_Slate_Light", "#56647F", roughness=0.28)
    yellow = K.plastic("PJ_Hazard_Yellow", "#FFD234", roughness=0.26)

    base_out = K.rounded_rect(W, W, 0.15, seg=4)
    K.add_part(root, coll, "base", K.prism(base_out, 0.0, TIER_Z), slate, 0.06, seg=3, angle=40)

    tier_out = K.rounded_rect(W - 0.08, W - 0.08, 0.12, seg=4)
    tier = K.prism(tier_out, TIER_Z - 0.02, HEIGHT - 0.02)
    K.set_bevel_weight(tier, K.loop_at(tier_out, HEIGHT - 0.02))
    K.add_part(root, coll, "tier", tier, slate_top, 0.07, seg=3, limit="WEIGHT")

    K.add_part(root, coll, "hazard", hazard_plate(0.62, HEIGHT - 0.04, HEIGHT), [yellow, shared["ink"]],
               0.01, seg=2, limit="WEIGHT")

    # padlock: body faces the front (-Y)
    bw, bh, bd = 0.25, 0.19, 0.12
    body = K.prism(K.rounded_rect(bw, bh, 0.06, seg=3), -bd / 2, bd / 2)
    K.place(body, (0, 0.04, HEIGHT - 0.005 + bh / 2), rot=(90, 0, 0))
    K.add_part(root, coll, "lock", body, shared["gold"], 0.03, seg=3, angle=40)

    zc = HEIGHT - 0.005 + bh / 2
    slot = K.place(K.prism(K.rounded_rect(0.024, 0.06, 0.012, seg=2), 0, 0.012), (0, -0.035, 0))
    hole = K.join(K.prism(K.circle_outline(0.028, 10), 0, 0.012), slot)
    K.place(hole, (0, 0.04 - bd / 2 + 0.004, zc + 0.02), rot=(90, 0, 0))
    K.add_part(root, coll, "keyhole", hole, shared["ink"])

    top = HEIGHT - 0.005 + bh
    shackle = K.torus(0.075, 0.024, 12, 8, arc=math.pi)
    K.place(shackle, (0, 0.04, top - 0.012), rot=(90, 0, 0))
    K.add_part(root, coll, "shackle", shackle, shared["silver"])

    K.studio(CELLS, TOTAL_H)
    return K.check(root, CELLS, TOTAL_H)


if __name__ == "__main__":
    K.main(build)
