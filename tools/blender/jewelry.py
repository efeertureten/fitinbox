"""Open jewelry box (jewelry), grid 2 x 2.

Purple rounded rim, velvet floor split in four by a cross divider, and in the four bays: a gold
ring with a blue gem, a pearl bracelet, two drop earrings and a watch. The clear lid that can
cap it is a separate item (lid.py).
  Blender MCP:  import jewelry; jewelry.build()
  Headless:     Blender -b --factory-startup --python tools/blender/jewelry.py -- --export x.glb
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

import toy_kit as K  # noqa: E402

NAME = "jewelry"
CELLS = (2, 2)
HEIGHT = 0.42
W = CELLS[0] * K.FILL          # 1.84
RIM = 0.16
INNER = W - 2 * RIM            # 1.52
FLOOR = 0.15                   # velvet top
Q = INNER / 4                  # bay centre offset


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    purple = K.plastic("PJ_Jewelry_Purple", "#A55BE6", roughness=0.26)
    velvet = K.plastic("PJ_Velvet", "#6A2DBE", roughness=0.30)
    velvet_dark = K.plastic("PJ_Velvet_Dark", "#4F1F9A", roughness=0.30)
    gem = K.plastic("PJ_Gem_Blue", "#3FE0FF", roughness=0.22)
    pearl = K.plastic("PJ_Pearl", "#FFF4EC", roughness=0.22)
    pink = K.plastic("PJ_Earring_Pink", "#FF86C2", roughness=0.24)

    rim, ro, ri = K.frame(W, W, 0.26, INNER, INNER, 0.1, 0.0, HEIGHT, seg=3)
    K.set_bevel_weight(rim, K.loop_at(ro, HEIGHT), 1.0)
    K.set_bevel_weight(rim, K.loop_at(ri, HEIGHT), 0.7)
    K.set_bevel_weight(rim, K.loop_at(ro, 0.0), 0.5)
    K.add_part(root, coll, "rim", rim, purple, 0.06, seg=3, limit="WEIGHT")

    # velvet floor (its edges hide inside the rim) and the cross divider
    K.add_part(root, coll, "floor", K.prism(K.rounded_rect(INNER + 0.02, INNER + 0.02, 0.11, seg=3), 0.01, FLOOR), velvet)
    x = K.cross_outline(INNER / 2 + 0.01, 0.028)
    cross = K.prism(x, FLOOR - 0.01, FLOOR + 0.1)
    K.set_bevel_weight(cross, K.loop_at(x, FLOOR + 0.1))
    K.add_part(root, coll, "divider", cross, velvet_dark, 0.012, seg=2, limit="WEIGHT")

    # back left: gold ring standing tilted, blue gem on top
    rc = (-Q, Q, FLOOR + 0.085)
    ring = K.place(K.torus(0.1, 0.026, 14, 6), rc, rot=(50, 0, 25))
    K.add_part(root, coll, "ring", ring, shared["gold"])
    top = (rc[0] - 0.1 * math.cos(math.radians(50)) * math.sin(math.radians(25)),
           rc[1] + 0.1 * math.cos(math.radians(50)) * math.cos(math.radians(25)),
           rc[2] + 0.1 * math.sin(math.radians(50)) + 0.026 + 0.03)
    stone = K.place(K.sphere(1.0, (0, 0, 0), 4, 2), top, rot=(0, 0, 45), scale=(0.05, 0.05, 0.04))
    K.add_part(root, coll, "gem", stone, gem)

    # back right: pearl bracelet
    pearls = []
    for k in range(7):
        a = 2 * math.pi * k / 7
        pearls.append(K.sphere(0.044, (Q + 0.15 * math.cos(a), Q + 0.15 * math.sin(a), FLOOR + 0.036), 8, 4))
    K.add_part(root, coll, "bracelet", K.join(*pearls), pearl)

    # front left: two drop earrings with gold studs
    drops, studs = [], []
    for dx in (-0.09, 0.09):
        drops.append(K.place(K.sphere(1.0, (0, 0, 0), 8, 5), (-Q + dx, -Q - 0.02, FLOOR + 0.03), scale=(0.05, 0.065, 0.035)))
        studs.append(K.sphere(0.026, (-Q + dx, -Q + 0.075, FLOOR + 0.022), 4, 3))
    K.add_part(root, coll, "earrings", K.join(*drops), pink)
    K.add_part(root, coll, "studs", K.join(*studs), shared["gold"])

    # front right: watch (gold case, white face) on two straps
    wx, wy = Q, -Q
    case, _ = K.lathe([(0.12, 0.0), (0.12, 0.04), (0.1, 0.05), (0.085, 0.034)], 16)
    K.tag_faces(case, 1, lambda f: f.calc_center_median().z > 0.033 and f.calc_area() > 0.005)
    K.place(case, (wx, wy, FLOOR))
    K.add_part(root, coll, "watch", case, [shared["gold"], shared["white"]])
    straps = []
    for sy in (-1, 1):
        st = K.box(-0.055, 0.0, 0.0, 0.055, 0.17, 0.022)
        K.place(st, (0, 0.1 if sy > 0 else -0.27, 0))
        straps.append(st)
    st = K.place(K.join(*straps), (wx, wy, FLOOR), rot=(0, 0, 30))
    K.add_part(root, coll, "straps", st, pink, 0.008, seg=1)
    hands = K.join(K.box(-0.006, 0, 0, 0.006, 0.06, 0.006), K.place(K.box(-0.006, 0, 0, 0.006, 0.045, 0.006), rot=(0, 0, -110)))
    K.place(hands, (wx, wy, FLOOR + 0.034))
    K.add_part(root, coll, "hands", hands, shared["ink"])

    K.studio(CELLS, HEIGHT)
    return K.check(root, CELLS, HEIGHT)


if __name__ == "__main__":
    K.main(build)
