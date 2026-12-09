"""The running water's baked frames (blender/bake_water.py): which exist, and where they are kept.

Shower, per head: SM_Water_<head>_S00.. (the water starting) then _L00.. (a 2 s loop). Tap, per tap and the basins it
can stand over: SM_TapWater_<tap>_<basin>_S00.., _L00.. (a 0.5 s loop). CommandBusWater (C++) plays them at 30 frames a
second, so the counts here and there must agree (test_water_values.py checks).
"""

import os

from .settings import ROOT, G

WATER_DIR = G + "/Meshes/Water"  # kept across builds (build.clear): the frames are baked in Blender, not by the build
WATER_CONTENT = os.path.join(ROOT, "unreal", "Content", "Inhabit", "Meshes", "Water")  # the same folder on disk
WATER_FBX = os.path.join(ROOT, "blender", "export", "water.fbx")  # a new bake, imported when it is there

SHOWER_HEADS = ("A", "B", "C")
SHOWER_FRAMES = (24, 60)  # start, loop: 0.8 s and 2 s
# The deck taps (A, C) can't stand over the Vox rectangle basin (C): the control server's pairing rule
# (room/pairing.ts).
TAP_BASINS = {"A": "AB", "B": "ABC", "C": "AB", "D": "ABC"}
TAP_FRAMES = (6, 15)  # start, loop: 0.2 s and 0.5 s


def frames(prefix, start, loop):
    return [f"{prefix}_S{k:02d}" for k in range(start)] + [f"{prefix}_L{k:02d}" for k in range(loop)]


def frame_names():
    """Every baked frame's mesh name, shower then tap."""
    names = []
    for head in SHOWER_HEADS:
        names += frames(f"SM_Water_{head}", *SHOWER_FRAMES)
    for tap, basins in TAP_BASINS.items():
        for basin in basins:
            names += frames(f"SM_TapWater_{tap}_{basin}", *TAP_FRAMES)
    return names
