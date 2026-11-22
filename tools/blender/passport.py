"""Passport (passport), grid 1 x 2 (X long), 0.36 high.

Navy covers with soft rounded edges, a cream page block showing on three sides, a rounded
spine at the back and a raised gold globe on the top cover.
  Blender MCP:  import passport; passport.build()
  Headless:     Blender -b --factory-startup --python tools/blender/passport.py -- --export x.glb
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

NAME = "passport"
CELLS = (2, 1)
HEIGHT = 0.36                                  # cover to cover
TOTAL_H = 0.40                                 # with the raised globe

L, S = CELLS[0] * K.FILL, CELLS[1] * K.FILL   # 1.84 x 0.92
COVER_T = 0.09
COVER_R = 0.12
PAGES_INSET = 0.035
GLOBE = (-0.44, -0.02)                        # emblem centre on the top cover (x, y)


def build(clean=True):
    root, coll = K.start_item(NAME, clean)
    shared = K.palette()
    cover = K.plastic("PJ_Passport_Navy", "#1E35B5", roughness=0.28)
    pages = K.plastic("PJ_Paper", "#FFF4DE", roughness=0.30)
    outline = K.rounded_rect(L, S, COVER_R, seg=4)

    K.add_part(root, coll, "cover_bottom", K.prism(outline, 0.0, COVER_T), cover, 0.03, seg=3)
    K.add_part(root, coll, "cover_top", K.prism(outline, HEIGHT - COVER_T, HEIGHT), cover, 0.03, seg=3)

    # pages: inset on the front and both ends, flush with the spine at the back (+Y)
    pw, pd = L - 2 * PAGES_INSET, S - PAGES_INSET - 0.06
    page_outline = [(x, y - 0.0175) for x, y in K.rounded_rect(pw, pd, 0.07, seg=4)]
    K.add_part(root, coll, "pages", K.prism(page_outline, COVER_T - 0.01, HEIGHT - COVER_T + 0.01), pages)

    # spine: a rounded bar joining the covers along the back edge
    spine = K.prism(K.rounded_rect(L - 0.06, 0.1, 0.05, seg=3), COVER_T - 0.02, HEIGHT - COVER_T + 0.02)
    K.place(spine, (0, S / 2 - 0.05, 0))
    K.add_part(root, coll, "spine", spine, cover)  # its ends sit inside the covers: no bevel needed

    # gold globe: outer ring, equator, one meridian, raised on the cover
    z = HEIGHT + 0.012
    ring = K.place(K.torus(0.2, 0.03, 20, 5), (*GLOBE, z), scale=(1, 1, 0.7))
    meridian = K.place(K.torus(0.2, 0.024, 16, 4), (*GLOBE, z), scale=(0.42, 1, 0.65))
    bar = K.prism(K.rounded_rect(0.4, 0.044, 0.022, seg=2), z - 0.014, z + 0.012)
    K.place(bar, (*GLOBE, 0))
    K.add_part(root, coll, "globe", K.join(ring, meridian, bar), shared["gold"])

    # gold title bar to the right of the globe
    t_out = K.rounded_rect(0.5, 0.08, 0.04, seg=3)
    title = K.prism(t_out, HEIGHT - 0.004, HEIGHT + 0.02)
    K.set_bevel_weight(title, K.loop_at(t_out, HEIGHT + 0.02))
    K.place(title, (0.38, -0.02, 0))
    K.add_part(root, coll, "title", title, shared["gold"], 0.012, seg=2, limit="WEIGHT")

    K.studio(CELLS, TOTAL_H)
    return K.check(root, CELLS, TOTAL_H)


if __name__ == "__main__":
    K.main(build)
