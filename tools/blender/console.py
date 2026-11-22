"""Handheld game console (console), grid 1 x 3 (X long).

Chunky orange body with round ends, a dark bezel with a glossy blue screen, a d-pad on the
left, two round buttons on the right and two small pill buttons.
  Blender MCP:  import console; console.build()
  Headless:     Blender -b --factory-startup --python tools/blender/console.py -- --export x.glb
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

NAME = "console"
CELLS = (3, 1)
HEIGHT = 0.30                  # body
TOTAL_H = 0.36                 # with buttons
L, S = CELLS[0] * K.FILL, CELLS[1] * K.FILL   # 2.76 x 0.92


def raised(outline, z0, z1, bevel_w):
    """A small plate on the body: prism whose top edge alone is bevelled (weights)."""
    bm = K.prism(outline, z0, z1)
    K.set_bevel_weight(bm, K.loop_at(outline, z1))
    return bm


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    body_m = K.plastic("PJ_Console_Orange", "#FF9A3C", roughness=0.26)
    screen_m = K.plastic("PJ_Screen_Blue", "#2F86F5", roughness=0.22)
    btn_a = K.plastic("PJ_Button_Coral", "#FF5C7A", roughness=0.24)
    btn_b = K.plastic("PJ_Button_Teal", "#35CFC6", roughness=0.24)

    # body: rounded ends, chunky top edge, smaller bottom edge
    outline = K.rounded_rect(L, S, 0.34, seg=5)
    body = K.prism(outline, 0.0, HEIGHT)
    K.set_bevel_weight(body, K.loop_at(outline, HEIGHT), 1.0)
    K.set_bevel_weight(body, K.loop_at(outline, 0.0), 0.45)
    K.add_part(root, coll, "body", body, body_m, 0.1, seg=4, limit="WEIGHT")

    # bezel + recessed screen (one part, two materials)
    b_out = K.rounded_rect(1.04, 0.64, 0.09, seg=3)
    bezel = raised(b_out, HEIGHT - 0.01, HEIGHT + 0.018, 0.012)
    face = K.top_face(bezel, HEIGHT + 0.018)
    import bmesh
    bmesh.ops.inset_individual(bezel, faces=[face], thickness=0.075, depth=-0.008)
    K.tag_faces(bezel, 1, lambda f: f is face)
    K.add_part(root, coll, "screen", bezel, [shared["ink"], screen_m], 0.012, seg=2, limit="WEIGHT")

    # d-pad (left)
    d_out = K.cross_outline(0.13, 0.045)
    dpad = raised(d_out, HEIGHT - 0.01, HEIGHT + 0.035, 0.014)
    K.place(dpad, (-0.9, 0.02, 0))
    K.add_part(root, coll, "dpad", dpad, shared["ink"], 0.014, seg=2, limit="WEIGHT")

    # two round buttons (right)
    for name, mat, (x, y) in (("button_a", btn_a, (0.98, 0.1)), ("button_b", btn_b, (0.8, -0.1))):
        c = K.circle_outline(0.085, 16)
        btn = raised(c, HEIGHT - 0.01, TOTAL_H, 0.02)
        K.place(btn, (x, y, 0))
        K.add_part(root, coll, name, btn, mat, 0.02, seg=2, limit="WEIGHT")

    # start / select pills
    for name, x in (("select", -0.64), ("start", 0.64)):
        p = K.rounded_rect(0.12, 0.045, 0.0225, seg=3)
        pill = raised(p, HEIGHT - 0.01, HEIGHT + 0.016, 0.008)
        K.place(pill, (x, -0.3, 0), rot=(0, 0, 20 if x > 0 else -20))
        K.add_part(root, coll, name, pill, shared["ink"], 0.008, seg=2, limit="WEIGHT")

    K.studio(CELLS, TOTAL_H)
    return K.check(root, CELLS, TOTAL_H)


if __name__ == "__main__":
    K.main(build)
