"""First-aid case (kit), grid 2 x 2.

Coral case: a base and a lid whose rounded edges meet in a soft seam, a white disc with a
red cross on top, and a dark folding handle on the front.
  Blender MCP:  import kit; kit.build()
  Headless:     Blender -b --factory-startup --python tools/blender/kit.py -- --export x.glb
"""
import os
import sys

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # exec'd through the MCP add-on
    HERE = None
if HERE and HERE not in sys.path:
    sys.path.insert(0, HERE)

import toy_kit as K  # noqa: E402

NAME = "kit"
CELLS = (2, 2)
HEIGHT = 0.52                  # case
TOTAL_H = 0.57                 # with the cross
W = CELLS[0] * K.FILL          # 1.84
HANDLE_OUT = 0.07              # handle depth in front of the case
D = CELLS[1] * K.FILL - HANDLE_OUT
YC = HANDLE_OUT / 2            # case sits back so case + handle fill 0.92 x 2 around the pivot
SEAM_Z = 0.29


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    coral = K.plastic("PJ_Kit_Coral", "#FF6B5E", roughness=0.26)
    red = K.plastic("PJ_Kit_Red", "#E8253F", roughness=0.24)
    rubber = K.plastic("PJ_Handle_Plum", "#3B2E48", roughness=0.30)

    outline = [(x, y + YC) for x, y in K.rounded_rect(W, D, 0.3, seg=4)]
    base = K.prism(outline, 0.0, SEAM_Z)
    K.set_bevel_weight(base, K.loop_at(outline, SEAM_Z), 1.0)
    K.set_bevel_weight(base, K.loop_at(outline, 0.0), 0.6)
    K.add_part(root, coll, "base", base, coral, 0.07, seg=3, limit="WEIGHT")

    lid = K.prism(outline, SEAM_Z - 0.005, HEIGHT)
    K.set_bevel_weight(lid, K.loop_at(outline, HEIGHT), 1.0)
    K.set_bevel_weight(lid, K.loop_at(outline, SEAM_Z - 0.005), 0.5)
    K.add_part(root, coll, "lid", lid, coral, 0.13, seg=4, limit="WEIGHT")

    # white disc + red cross on the lid
    c = K.circle_outline(0.4, 24)
    disc = K.prism(c, HEIGHT - 0.01, HEIGHT + 0.02)
    K.set_bevel_weight(disc, K.loop_at(c, HEIGHT + 0.02))
    K.place(disc, (0, YC, 0))
    K.add_part(root, coll, "disc", disc, shared["white"], 0.014, seg=2, limit="WEIGHT")

    x = K.cross_outline(0.25, 0.085)
    cross = K.prism(x, HEIGHT + 0.01, TOTAL_H)
    K.set_bevel_weight(cross, K.loop_at(x, TOTAL_H))
    K.place(cross, (0, YC, 0))
    K.add_part(root, coll, "cross", cross, red, 0.016, seg=2, limit="WEIGHT")

    # folding handle on the front face: a flat U loop and two mounts
    front = -D / 2 + YC
    hz = SEAM_Z + 0.02
    loop = K.torus(0.24, 0.035, 12, 8, arc=3.14159265)  # 8 sides: a vertex at the front
    K.place(loop, (0, front - 0.035, hz), rot=(-90, 0, 0))  # U hanging down
    K.add_part(root, coll, "handle", loop, rubber)
    for sx in (-1, 1):
        m = K.box(-0.05, -0.03, -0.05, 0.05, 0.03, 0.05)
        K.place(m, (sx * 0.24, front - 0.02, hz))
        K.add_part(root, coll, f"mount_{'l' if sx < 0 else 'r'}", m, rubber, 0.02, seg=2)

    K.studio(CELLS, TOTAL_H)
    return K.check(root, CELLS, TOTAL_H)


if __name__ == "__main__":
    K.main(build)
