"""Packing-cube organizer (organizer), grid 2 x 3 (X long).

Puffy teal fabric cube, a dark mesh window on top framed by a silver zip track, and two
zipper sliders with pull tabs at the front right.
  Blender MCP:  import organizer; organizer.build()
  Headless:     Blender -b --factory-startup --python tools/blender/organizer.py -- --export x.glb
"""
import os
import sys

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # exec'd through the MCP add-on
    HERE = None
if HERE and HERE not in sys.path:
    sys.path.insert(0, HERE)

import bmesh  # noqa: E402
import toy_kit as K  # noqa: E402

NAME = "organizer"
CELLS = (3, 2)
HEIGHT = 0.58                  # cube
TOTAL_H = 0.62                 # with the zip sliders
PIPE = 0.03                    # piping band sticks out this much all round
L, S = CELLS[0] * K.FILL - 2 * PIPE, CELLS[1] * K.FILL - 2 * PIPE
XC = 0.0
PIPE_Z = 0.3
WIN_W, WIN_D = 2.0, 1.16       # top window


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    teal = K.plastic("PJ_Organizer_Teal", "#2AAEA5", roughness=0.28)
    # mesh is fabric, not plastic: matte, no coat (a glossy dark panel read as a glass screen)
    mesh_m = K.material("PJ_Organizer_Mesh", "#173F43", roughness=0.6, coat=0.0)
    strap = K.plastic("PJ_Organizer_Strap", "#16807A", roughness=0.30)

    outline = [(x + XC, y) for x, y in K.rounded_rect(L, S, 0.38, seg=4)]
    body = K.prism(outline, 0.0, HEIGHT)
    K.set_bevel_weight(body, K.loop_at(outline, HEIGHT), 1.0)
    K.set_bevel_weight(body, K.loop_at(outline, 0.0), 0.45)
    K.add_part(root, coll, "body", body, teal, 0.2, seg=4, limit="WEIGHT")

    # zip track (silver rim) + recessed dark mesh window: one plate, two materials
    w_out = [(x + XC, y) for x, y in K.rounded_rect(WIN_W, WIN_D, 0.22, seg=4)]
    win = K.prism(w_out, HEIGHT - 0.015, HEIGHT + 0.012)
    K.set_bevel_weight(win, K.loop_at(w_out, HEIGHT + 0.012))
    face = K.top_face(win, HEIGHT + 0.012)
    bmesh.ops.inset_individual(win, faces=[face], thickness=0.05, depth=-0.012)
    K.tag_faces(win, 1, lambda f: f == face)
    K.add_part(root, coll, "window", win, [shared["silver"], mesh_m], 0.014, seg=2, limit="WEIGHT")

    # two zipper sliders + pull tabs on the front stretch of the track
    for i, (x, turn) in enumerate(((0.42, -10), (0.74, 14))):
        y = -WIN_D / 2 + 0.025
        slider = K.box(-0.09, -0.06, 0, 0.09, 0.06, 0.045)
        K.place(slider, (x, y, HEIGHT - 0.005))
        K.add_part(root, coll, f"slider_{i}", slider, shared["silver"], 0.018, seg=2)
        tab_out = K.rounded_rect(0.11, 0.26, 0.05, seg=3)
        tab = K.prism(tab_out, 0.0, 0.022)
        K.set_bevel_weight(tab, K.loop_at(tab_out, 0.022))
        K.place(tab, (x, y - 0.12, HEIGHT + 0.0), rot=(0, 0, turn))
        K.add_part(root, coll, f"pull_{i}", tab, shared["silver"], 0.009, seg=2, limit="WEIGHT")

    # piping band round the middle, where the two fabric halves are sewn
    full = K.FILL * CELLS[0], K.FILL * CELLS[1]
    pipe, po, pi = K.frame(full[0], full[1], 0.38 + PIPE, L - 0.02, S - 0.02, 0.37, PIPE_Z - 0.03, PIPE_Z + 0.03, seg=4)
    K.set_bevel_weight(pipe, K.loop_at(po, PIPE_Z + 0.03))
    K.set_bevel_weight(pipe, K.loop_at(po, PIPE_Z - 0.03))
    K.add_part(root, coll, "piping", pipe, strap, 0.025, seg=2, limit="WEIGHT")

    K.studio(CELLS, TOTAL_H)
    return K.check(root, CELLS, TOTAL_H)


if __name__ == "__main__":
    K.main(build)
