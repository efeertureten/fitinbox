"""Joker perfume (joker), grid 1 x 1 x 1.1: the perfume bottle in golden yellow.

Same body, neck and cap shapes as perfume.py; a white star in place of the label, a solid
gold ball cap and two little sparkles on the shoulders.
  Blender MCP:  import joker; joker.build()
  Headless:     Blender -b --factory-startup --python tools/blender/joker.py -- --export x.glb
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
import perfume as P  # noqa: E402

NAME = "joker"
CELLS = P.CELLS
HEIGHT = P.HEIGHT


def star_mesh():
    """White five-point star on the front face, sticking out like the perfume's label."""
    r_out, r_in = 0.13, 0.058
    out = K.star_outline(5, r_out, r_in)
    z0, z1 = P.HALF - P.LABEL_OUT - 0.01, P.HALF          # 0.43 .. 0.46, turned to -Y below
    bm = K.prism(out, z0, z1)
    K.set_bevel_weight(bm, K.loop_at(out, z1))
    zc = P.BODY_BEVEL + (P.BODY_H - 2 * P.BODY_BEVEL) / 2
    shift = (r_out - r_out * 0.809) / 2                  # centre the star's height (top tip vs lower tips)
    return K.place(bm, (0, 0, zc - shift), rot=(90, 0, 0))


def sparkles():
    pieces = []
    for x, y, s in ((-0.27, -0.25, 1.0), (0.28, 0.2, 0.75)):
        out = K.star_outline(4, 0.07 * s, 0.024 * s, rot=0)
        sp = K.prism(out, P.BODY_H - 0.01, P.BODY_H + 0.018)
        K.set_bevel_weight(sp, K.loop_at(out, P.BODY_H + 0.018))
        pieces.append(K.place(sp, (x, y + P.YC, 0), rot=(0, 0, 45 if s < 1 else 0)))
    return K.join(*pieces)


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    glass = K.plastic("PJ_Joker_Glass", "#F5B324", roughness=0.24, transmission=0.25)

    body = K.box(-P.HALF, -P.HALF + P.LABEL_OUT, 0.0, P.HALF, P.HALF, P.BODY_H)
    K.add_part(root, coll, "body", body, glass, P.BODY_BEVEL, seg=4)
    K.add_part(root, coll, "star", star_mesh(), shared["white"], 0.008, seg=2, limit="WEIGHT")
    K.add_part(root, coll, "sparkles", sparkles(), shared["white"], 0.006, seg=1, limit="WEIGHT")
    K.add_part(root, coll, "neck", P.neck_mesh(), shared["gold"], 0.025, seg=3, limit="WEIGHT")
    K.add_part(root, coll, "cap", K.sphere(P.CAP_R, (0.0, P.YC, P.CAP_Z), 24, 10), shared["gold"])

    K.studio(CELLS, HEIGHT)
    return K.check(root, CELLS, HEIGHT)


if __name__ == "__main__":
    K.main(build)
