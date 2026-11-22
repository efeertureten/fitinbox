"""Squeezed beach towel (towel-compressed), grid 1 x 2: towel.py with compressed=True.
  Headless:  Blender -b --factory-startup --python tools/blender/towel_compressed.py -- --export x.glb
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
import towel  # noqa: E402

NAME = "towel-compressed"
CELLS = (2, 1)
HEIGHT = TOTAL_H = towel.TOTAL_H


def build(clean=True):
    return towel.build(clean, compressed=True)


if __name__ == "__main__":
    K.main(build)
