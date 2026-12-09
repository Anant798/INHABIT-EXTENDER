"""The lights' numbers, and that tablet/assets/lights.json (written by the last level build) still matches them."""

import json
import math
import unittest

from inhabit_level.light_values import (
    MIRROR_RING,
    RECTS,
    SPOT_HEIGHT,
    SPOTS,
    STATES,
    led_material,
    mirror_ring,
    srgb,
    watts,
)
from inhabit_level.settings import LIGHTS_JSON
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


class SrgbTest(unittest.TestCase):
    def test_linear_to_srgb_bytes(self):
        self.assertEqual(srgb((0, 1, 0.5)), (0, 255, 188))


class LightsJsonTest(unittest.TestCase):
    def test_lights_json_matches_the_light_positions(self):
        expected = {n: plan_mm(*unreal_cm(x, y, z)) for n, (x, y, z, *_) in RECTS.items()}
        expected.update({n: plan_mm(*unreal_cm(*p)) for n, p in mirror_ring()})
        expected.update({n: plan_mm(*unreal_cm(x, y, SPOT_HEIGHT)) for n, (x, y) in SPOTS.items()})
        with open(LIGHTS_JSON, encoding="utf8") as f:
            self.assertEqual(json.load(f), expected)


class UnitsTest(unittest.TestCase):
    def test_blender_metres_to_unreal_cm_flips_y(self):
        self.assertEqual(unreal_cm(1.0, 2.0, 3.0), (100.0, -200.0, 300.0))

    def test_unreal_cm_to_plan_mm_flips_y_back_and_rounds(self):
        self.assertEqual(plan_mm(105.04, -70.06, 150.0), [1050, 701, 1500])


if __name__ == "__main__":
    unittest.main()
