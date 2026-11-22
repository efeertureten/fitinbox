"""Rolled beach towel (towel 1 x 3) and its squeezed state (towel-compressed 1 x 2), X long.

A pink / white striped roll with rolled-layer rings on both ends, a brown strap with a gold
buckle and short fringe tassels. The compressed towel is shorter and taller, stripes closer.
  Blender MCP:  import towel; towel.build()            # or towel.build(compressed=True)
  Headless:     Blender -b --factory-startup --python tools/blender/towel.py -- --export x.glb [--compressed 1]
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

NAME = "towel"
CELLS = (3, 1)
HEIGHT = 0.82
TOTAL_H = 0.90                 # either state, buckle included
STEPS = 20                     # around the roll; a multiple of 4 so it reaches the full 0.92
R = K.FILL / 2                 # outer radius with the strap: 0.46
STRAP_T = 0.022                # strap thickness
RR = R - STRAP_T               # the roll itself
FRINGE = 0.075                 # tassels stick out this far past each end


def variant(compressed):
    if compressed:
        return {"name": "towel-compressed", "cells": (2, 1), "squash": 0.95, "bands": 5}
    return {"name": "towel", "cells": (3, 1), "squash": 0.86, "bands": 7}


def roll_mesh(length, bands):
    """Roll along Z (turned to X later): striped sides, layer rings on the ends."""
    zA, zB = -length / 2, length / 2
    widths = [1.0 if k % 2 == 0 else 0.55 for k in range(bands)]   # wide pink, narrow white
    edges = [zA]
    for w in widths:
        edges.append(edges[-1] + length * w / sum(widths))
    profile = [(0.17, zA), (0.31, zA)] + [(RR, z) for z in edges] + [(0.31, zB), (0.17, zB)]
    bm, rings = K.lathe(profile, STEPS)
    K.set_bevel_weight(bm, K.ring_edge(zA, RR))
    K.set_bevel_weight(bm, K.ring_edge(zB, RR))

    def which(f):  # 0 pink / 1 white, by stripe or end ring
        c = f.calc_center_median()
        rad = math.hypot(c.x, c.y)
        if abs(abs(c.z) - length / 2) < 1e-4:          # end faces
            return 0 if rad < 0.17 or rad > 0.31 else 1
        k = next(i for i in range(bands) if c.z <= edges[i + 1] + 1e-6)
        return k % 2
    K.tag_faces(bm, 1, lambda f: which(f) == 1)
    return bm


def build(clean=True, compressed=False):
    v = variant(compressed)
    root, coll = K.start_item(v["name"], clean)
    shared = K.palette()
    pink = K.plastic("PJ_Towel_Pink", "#FF8FBE", roughness=0.30)
    white = K.plastic("PJ_Towel_White", "#FFF7F2", roughness=0.30)
    leather = K.plastic("PJ_Strap_Brown", "#8C4A2F", roughness=0.28)
    L = v["cells"][0] * K.FILL
    length = L - 2 * FRINGE
    sq = v["squash"]
    h = 2 * R * sq                                   # roll height after the squash

    def lay(bm):
        """Roll axis Z -> X, squash vertically, sit on the ground."""
        K.place(bm, rot=(0, 90, 0))
        K.place(bm, scale=(1, 1, sq))
        return K.place(bm, (0, 0, h / 2))

    K.add_part(root, coll, "roll", lay(roll_mesh(length, v["bands"])), [pink, white], 0.07, seg=3, limit="WEIGHT")

    # strap: a thin band around the roll, a little right of centre
    bx = length * 0.12
    band, _ = K.lathe([(RR - 0.02, -0.085), (R, -0.085), (R, 0.085), (RR - 0.02, 0.085)],
                      STEPS, cap_bottom=False, cap_top=False)
    K.set_bevel_weight(band, K.ring_edge(-0.085, R))
    K.set_bevel_weight(band, K.ring_edge(0.085, R))
    band = lay(band)
    K.place(band, (bx, 0, 0))
    K.add_part(root, coll, "strap", band, leather, 0.012, seg=2, limit="WEIGHT")

    # gold buckle on top of the strap
    top = h
    buckle, bo, bi = K.frame(0.2, 0.24, 0.05, 0.11, 0.15, 0.02, -0.012, 0.016, seg=2)
    K.set_bevel_weight(buckle, K.loop_at(bo, 0.016))
    K.set_bevel_weight(buckle, K.loop_at(bi, 0.016))
    K.place(buckle, (bx, 0, top - 0.004))
    K.add_part(root, coll, "buckle", buckle, shared["gold"], 0.008, seg=2, limit="WEIGHT")

    # fringe: four tassels per end, fanned along the lower edge of each end
    tassels = []
    for sx in (-1, 1):
        for k, a in enumerate((215, 245, 295, 325)):
            t = K.sphere(1.0, (0, 0, 0), 6, 4)
            ang = math.radians(a)
            y, z = math.cos(ang) * RR * 0.8, math.sin(ang) * RR * 0.8 * sq + h / 2
            K.place(t, (sx * (L / 2 - FRINGE / 2), y, z), scale=(FRINGE / 2 + 0.008, 0.036, 0.036))
            tassels.append(t)
    fr = K.join(*tassels)
    # pull the tassel tips exactly to the item's ends (92 % of the cells)
    xs = [vv.co.x for vv in fr.verts]
    k = (L / 2) / max(map(abs, xs))
    for vv in fr.verts:
        vv.co.x *= k
    K.add_part(root, coll, "fringe", fr, pink)

    K.studio(v["cells"], TOTAL_H)
    return K.check(root, v["cells"], TOTAL_H)


if __name__ == "__main__":
    comp = "--compressed" in sys.argv
    K.main(lambda: build(compressed=comp))
