"""Build every Pack Jam 3D item, check it against the style rules, export assets/3d/<name>.glb,
render a Cycles preview to assets/3d/preview/<name>.webp and write assets/3d/ingame.json (the
material settings the game should use for these files).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
      --python tools/blender/export_all.py -- [--only perfume,joker] [--no-render] [--size 512]

Exits with status 1 if any item breaks a rule (size, pivot, height, triangle budget); nothing is
written for that item.
"""
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402
import toy_kit as K  # noqa: E402

ITEMS = ["perfume", "joker", "passport", "console", "kit", "organizer",
         "towel", "towel_compressed", "jewelry", "lid", "divider"]
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "3d"))


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {"only": None, "render": True, "size": 512}
    for i, x in enumerate(a):
        if x == "--only":
            opts["only"] = a[i + 1].split(",")
        elif x == "--no-render":
            opts["render"] = False
        elif x == "--size":
            opts["size"] = int(a[i + 1])
    return opts


def main():
    opts = args()
    os.makedirs(os.path.join(OUT, "preview"), exist_ok=True)
    failed, rows = [], []
    for mod_name in opts["only"] or ITEMS:
        mod = importlib.import_module(mod_name)
        report = mod.build()
        name = report["name"]
        rows.append((name, report))
        if not report["ok"]:
            failed.append(name)
            print(f"PJ_FAIL {name}: {report['problems']}")
            continue
        K.export_glb(bpy.data.objects[name], os.path.join(OUT, name + ".glb"))
        if opts["render"]:
            K.preview(os.path.join(OUT, "preview", name + ".webp"), size=opts["size"], samples=96)
        print(f"PJ_OK {name} {report['tris']} tris {report['size']}")
    with open(os.path.join(OUT, "ingame.json"), "w") as f:
        json.dump(K.INGAME, f, indent=2)
        f.write("\n")
    print("PJ_SUMMARY " + json.dumps({n: {"tris": r["tris"], "size": r["size"], "ok": r["ok"]} for n, r in rows}))
    if failed:
        sys.exit(1)


main()
