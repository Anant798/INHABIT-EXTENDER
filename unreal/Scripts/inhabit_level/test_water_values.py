"""The water frames: the ones the build expects are the ones baked into the project, for every shower head and every
tap and basin the room allows, in the counts CommandBusWater (C++) plays."""

import json
import os
import re
import unittest

from inhabit_level.settings import ROOT
from inhabit_level.water_values import (
    SHOWER_FRAMES,
    SHOWER_HEADS,
    TAP_BASINS,
    TAP_FRAMES,
    WATER_CONTENT,
    frame_names,
)

CATALOGUE = os.path.join(ROOT, "control-server", "src", "catalogue", "catalogue.json")
WATER_H = os.path.join(ROOT, "unreal", "Source", "CommandBusClient", "CommandBusWater.h")


def options(item):
    with open(CATALOGUE, encoding="utf8") as f:
        return [o["value"] for o in json.load(f)[item]]


class WaterFramesTest(unittest.TestCase):
    def test_every_frame_is_in_the_project_and_nothing_else(self):
        baked = {os.path.splitext(f)[0] for f in os.listdir(WATER_CONTENT) if f.endswith(".uasset")}
        names = frame_names()
        self.assertEqual(len(names), len(set(names)))
        self.assertEqual(set(names), baked)
        self.assertEqual(len(names), 462)  # 3 x (24 + 60) shower, 10 x (6 + 15) tap

    def test_a_shower_for_every_head(self):
        self.assertEqual(list(SHOWER_HEADS), options("showerhead"))

    def test_a_stream_for_every_tap_and_basin_the_room_allows(self):
        deck = {"A", "C"}  # room/pairing.ts: deck taps don't go with the Vox rectangle basin (C)
        allowed = {(t, b) for t in options("tap") for b in options("washbasin") if not (t in deck and b == "C")}
        self.assertEqual({(t, b) for t, basins in TAP_BASINS.items() for b in basins}, allowed)

    def test_the_counts_are_the_ones_the_room_plays(self):
        with open(WATER_H, encoding="utf8") as f:
            h = f.read()
        played = {m[0]: (int(m[1]), int(m[2])) for m in re.findall(r"FCommandBusFlipbook (\w+)\{(\d+), (\d+)\}", h)}
        self.assertEqual(played, {"Shower": SHOWER_FRAMES, "Tap": TAP_FRAMES})


if __name__ == "__main__":
    unittest.main()
