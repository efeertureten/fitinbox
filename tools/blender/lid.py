"""Clear lid for the jewelry box (lid), grid 2 x 2.

Gold rounded frame, a pale blue see-through pane and a round gold knob. In the game it caps an
open jewelry box: set it on the box's rim (jewelry.HEIGHT).
  Blender MCP:  import lid; lid.build()
  Headless:     Blender -b --factory-startup --python tools/blender/lid.py -- --export x.glb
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

NAME = "lid"
CELLS = (2, 2)
HEIGHT = 0.06                  # frame
TOTAL_H = 0.19                 # with the knob
W = CELLS[0] * K.FILL          # 1.84
FRAME_IN = W - 0.18            # inner opening


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    glass = K.plastic("PJ_Lid_Glass", "#DDF3FF", roughness=0.22, transmission=0.85)

    frame, fo, fi = K.frame(W, W, 0.26, FRAME_IN, FRAME_IN, 0.17, 0.0, HEIGHT, seg=4)
    K.set_bevel_weight(frame, K.loop_at(fo, HEIGHT), 1.0)
    K.set_bevel_weight(frame, K.loop_at(fi, HEIGHT), 0.8)
    K.set_bevel_weight(frame, K.loop_at(fo, 0.0), 0.5)
    K.add_part(root, coll, "frame", frame, shared["gold"], 0.022, seg=3, limit="WEIGHT")

    # pane: its edge hides inside the frame
    pane = K.prism(K.rounded_rect(FRAME_IN + 0.04, FRAME_IN + 0.04, 0.19, seg=4), 0.012, 0.04)
    K.add_part(root, coll, "pane", pane, glass)

    knob, _ = K.lathe([(0.065, 0.03), (0.065, 0.07), (0.13, 0.09), (0.155, 0.13),
                       (0.13, 0.17), (0.075, TOTAL_H)], 16)
    K.add_part(root, coll, "knob", knob, shared["gold"])

    K.studio(CELLS, TOTAL_H)
    return K.check(root, CELLS, TOTAL_H)


if __name__ == "__main__":
    K.main(build)
