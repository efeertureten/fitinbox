"""Perfume bottle (perfume), grid 1 x 1 x 1.1.

Puffy square coral-pink glass body, cream embossed label on the front, brushed gold spray
neck and a round gold-glass cap.

  Blender MCP:  import sys; sys.path.insert(0, "<repo>/tools/blender"); import perfume; perfume.build()
  Headless:     Blender -b --python tools/blender/perfume.py -- [--save x.blend] [--export x.glb] [--render x.png]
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

NAME = "perfume"
CELLS = (1, 1)
HEIGHT = 1.1

# Layout (item space, Blender units). The label sticks out 0.02 at the front (-Y), so the
# body sits 0.01 towards +Y: the whole item then fills exactly 0.92 x 0.92 around the pivot.
HALF = K.FILL / 2            # 0.46
LABEL_OUT = 0.02
YC = LABEL_OUT / 2           # body / neck / cap centre in Y
BODY_H = 0.56
BODY_BEVEL = 0.16
COLLAR_R, COLLAR_Z0, COLLAR_Z1 = 0.21, BODY_H - 0.015, 0.61
NECK_R, NECK_Z1 = 0.12, 0.80
CAP_R = 0.20
CAP_Z = HEIGHT - CAP_R       # top of the cap touches 1.10


def palette():
    return {
        "glass": K.plastic("PJ_Perfume_Glass", "#FF4A6E", roughness=0.24, transmission=0.25),
        "label": K.plastic("PJ_Label_Cream", "#FFF1D9", roughness=0.28),
        "gold": K.metal("PJ_Gold", "#FFC95C", anisotropic=0.5),
        "cap": K.plastic("PJ_Cap_GoldGlass", "#FFD36E", roughness=0.22, transmission=0.6),
    }


def label_mesh():
    """Rounded cream plate on the body's front face: a flat border, then a short 45 degree
    step up to the raised (embossed) centre, so the emboss catches the light."""
    front_face_y = -HALF + LABEL_OUT                 # body front = -0.44
    y_back, y_front, y_raised = front_face_y + 0.01, -HALF + 0.009, -HALF
    outline = K.rounded_rect(0.40, 0.19, 0.06, seg=5)
    zc = BODY_BEVEL + (BODY_H - 2 * BODY_BEVEL) / 2   # middle of the flat front
    bm = bmesh.new()
    back = [bm.verts.new((x, y_back, zc + z)) for x, z in outline]
    front = [bm.verts.new((x, y_front, zc + z)) for x, z in outline]
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((back[i], back[j], front[j], front[i]))
    bm.faces.new(back)
    face = bm.faces.new(list(reversed(front)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.inset_individual(bm, faces=[face], thickness=0.024, depth=0.0)                 # flat border
    bmesh.ops.inset_individual(bm, faces=[face], thickness=0.010, depth=y_front - y_raised)  # 45 degree emboss step

    def outer_front_edge(e):  # plate rim only, not the border's inner edge
        return all(abs(v.co.y - y_front) < 1e-5 and
                   any(abs(le.other_vert(v).co.y - y_back) < 1e-5 for le in v.link_edges)
                   for v in e.verts)
    K.set_bevel_weight(bm, outer_front_edge)
    return bm


def neck_mesh():
    """Brushed gold collar + spray neck, one lathe. Only the visible corners get bevel weights."""
    profile = [(COLLAR_R, COLLAR_Z0), (COLLAR_R, COLLAR_Z1), (NECK_R, COLLAR_Z1), (NECK_R, NECK_Z1)]
    bm, _ = K.lathe(profile, steps=20, center=(0.0, YC))
    K.set_bevel_weight(bm, K.ring_edge(COLLAR_Z1, COLLAR_R, (0.0, YC)), 1.0)  # collar top edge
    K.set_bevel_weight(bm, K.ring_edge(COLLAR_Z1, NECK_R, (0.0, YC)), 0.6)    # fillet at the neck foot
    return bm


def build(clean=True):
    if clean:
        K.clean_scene()
    mats = palette()
    coll = K.collection(NAME)
    root = K.item_root(NAME, coll)

    body = K.mesh_object(f"{NAME}_body", K.box(-HALF, -HALF + LABEL_OUT, 0.0, HALF, HALF, BODY_H),
                         mats["glass"], root, coll)
    K.bevel(body, BODY_BEVEL, segments=4)
    K.smooth(body)

    label = K.mesh_object(f"{NAME}_label", label_mesh(), mats["label"], root, coll)
    K.bevel(label, 0.008, segments=2, limit="WEIGHT")  # small detail: 2 segments
    K.smooth(label)

    neck = K.mesh_object(f"{NAME}_neck", neck_mesh(), mats["gold"], root, coll)
    K.bevel(neck, 0.025, segments=3, limit="WEIGHT")
    K.smooth(neck)

    cap = K.mesh_object(f"{NAME}_cap", K.sphere(CAP_R, (0.0, YC, CAP_Z), 24, 10), mats["cap"], root, coll)
    K.smooth(cap)  # a sphere has no edges to bevel

    K.studio(CELLS, HEIGHT)
    return K.check(root, CELLS, HEIGHT)


if __name__ == "__main__":
    K.main(build)
