"""The lights' numbers, and that tablet/assets/lights.json and lighting.json (written by the last level build) still
match them."""

import json
import math
import os
import unittest

from inhabit_level.light_values import (
    MIRROR_RING,
    RECTS,
    SPOT_HEIGHT,
    SPOTS,
    STATES,
    led_material,
    lighting_schedule,
    mirror_ring,
    srgb_hex,
    watts,
)
from inhabit_level.settings import LIGHTING_JSON, LIGHTS_JSON, ROOT
from inhabit_level.units import plan_mm, unreal_cm


class WattsTest(unittest.TestCase):
    def test_side_coves_run_at_four_fifths(self):
        warm = STATES["Warm"]
        self.assertEqual(watts("L_Cove_North", warm), 80)
        self.assertEqual(watts("L_Cove_West", warm), 64)

    def test_the_mirror_ring_shares_the_mirror_watts(self):
        self.assertEqual(watts("L_Mirror_Back_3", STATES["Daylight"]), 40 / MIRROR_RING)

    def test_each_group(self):
        night = STATES["Night"]
        self.assertAlmostEqual(watts("L_Niche_West", night), 25.2 * 0.6)
        self.assertEqual(watts("L_Vanity_Under", night), 16)
        self.assertEqual(watts("L_Slat_Wash", night), 10)
        self.assertEqual(watts("L_Daylight_Fill", night), 0)
        self.assertEqual(watts("L_Down_WC", night), 8)

    def test_the_fill_panel_is_on_only_in_daylight(self):
        self.assertEqual([s for s in STATES if watts("L_Daylight_Fill", STATES[s])], ["Daylight"])


class MirrorRingTest(unittest.TestCase):
    def test_eight_lights_on_a_circle_round_the_mirror(self):
        ring = mirror_ring()
        self.assertEqual([n for n, _ in ring], [f"L_Mirror_Back_{k}" for k in range(8)])
        for _, (x, y, z) in ring:
            self.assertEqual(x, 3.040)
            self.assertAlmostEqual(math.hypot(y - 1.05, z - 1.70), 0.36)


class LedTest(unittest.TestCase):
    def test_daylight_strips_in_daylight_warm_otherwise(self):
        self.assertEqual(led_material("Daylight"), ("M_LED_Day", "M_LED_Day"))
        self.assertEqual(led_material("Night"), ("M_LED_Warm", "M_LED_Warm"))


class LightsJsonTest(unittest.TestCase):
    def test_lights_json_matches_the_light_positions(self):
        expected = {n: plan_mm(*unreal_cm(x, y, z)) for n, (x, y, z, *_) in RECTS.items()}
        expected.update({n: plan_mm(*unreal_cm(*p)) for n, p in mirror_ring()})
        expected.update({n: plan_mm(*unreal_cm(x, y, SPOT_HEIGHT)) for n, (x, y) in SPOTS.items()})
        with open(LIGHTS_JSON, encoding="utf8") as f:
            self.assertEqual(json.load(f), expected)


class LightingScheduleTest(unittest.TestCase):
    def test_linear_colours_read_as_srgb_hex(self):
        self.assertEqual(srgb_hex((1.0, 1.0, 1.0)), "#FFFFFF")
        self.assertEqual(srgb_hex((0.0, 0.0, 0.0)), "#000000")
        self.assertEqual(srgb_hex((0.002, 0.2140, 1.0)), "#077FFF")  # the dark end is linear, the rest a curve
        self.assertEqual([srgb_hex(s["color"]) for s in STATES.values()], ["#FFE5C5", "#FFFCF8", "#FFDDB8", "#FFCEA6"])

    def test_each_mood_in_all_and_across_the_room(self):
        moods = lighting_schedule()["moods"]
        self.assertEqual(list(moods), list(STATES))
        totals = {m: (d["lumens"], d["lux"]) for m, d in moods.items()}
        self.assertEqual(
            totals, {"Warm": (4535, 305), "Daylight": (4033, 271), "Evening": (3113, 209), "Night": (1593, 107)}
        )

    def test_every_light_counted_once(self):
        for mood, d in lighting_schedule()["moods"].items():
            self.assertEqual(sum(r["qty"] for r in d["lights"]), len(RECTS) + len(SPOTS) + 8, mood)
            for r in d["lights"]:
                self.assertEqual(r["lumens_total"], r["qty"] * r["lumens_each"])
            self.assertEqual(d["lumens"], sum(r["lumens_total"] for r in d["lights"]))

    def test_rows_from_the_moods_watts(self):
        warm = {r["light"]: r for r in lighting_schedule()["moods"]["Warm"]["lights"]}
        self.assertEqual(warm["Ceiling cove, long sides"]["lumens_each"], 640)  # 80 x 8
        self.assertEqual(warm["Ceiling cove, short sides"]["lumens_each"], 512)  # 80 x 0.8 x 8
        self.assertEqual(
            warm["Mirror halo (ring of points)"],
            {"light": "Mirror halo (ring of points)", "qty": 8, "lumens_each": 60, "lumens_total": 480},
        )
        self.assertEqual(warm["Daylight panel"]["lumens_total"], 0)  # off but listed, so every mood has the same rows

    def test_labelled_as_design_values(self):
        self.assertEqual(
            lighting_schedule()["note"], "Design values: 8 lm per scene unit; room lux = lumens x 0.5 / 7.43 m2 floor."
        )

    def test_lighting_json_matches_the_schedule(self):
        with open(LIGHTING_JSON, encoding="utf8") as f:
            self.assertEqual(json.load(f), lighting_schedule())

    def test_the_catalogue_shows_the_lights_own_colours(self):
        with open(os.path.join(ROOT, "control-server", "src", "catalogue", "catalogue.json"), encoding="utf8") as f:
            options = json.load(f)["lighting"]
        moods = lighting_schedule()["moods"]
        self.assertEqual([o["value"] for o in options], list(moods))
        for o in options:
            self.assertEqual(o["hex"], moods[o["value"]]["hex"], o["value"])


class UnitsTest(unittest.TestCase):
    def test_blender_metres_to_unreal_cm_flips_y(self):
        self.assertEqual(unreal_cm(1.0, 2.0, 3.0), (100.0, -200.0, 300.0))

    def test_unreal_cm_to_plan_mm_flips_y_back_and_rounds(self):
        self.assertEqual(plan_mm(105.04, -70.06, 150.0), [1050, 701, 1500])


if __name__ == "__main__":
    unittest.main()
