"""Unit tests for head_math.py (the tracker's maths). Run: see README.md (Python tests)."""

import unittest

import numpy as np
from head_math import CALIBRATE, HeadTracker, OneEuro, head_from

CENTRE = (320, 240, 60, 150)  # eye midpoint (px), eye gap (px), face width (px) at the centre pose


def face(mid_x=320.0, mid_y=240.0, gap=60.0, w=150.0):
    """One YuNet row: box x, y, w, h, then the right and left eye (the rest is unused here)."""
    box = [mid_x - w / 2, mid_y - w / 2, w, w]
    eyes = [mid_x - gap / 2, mid_y, mid_x + gap / 2, mid_y]
    return box + eyes + [0] * 7


def faces(*rows):
    return np.array(rows, np.float32)


class HeadFromTest(unittest.TestCase):
    def test_centre_pose_is_zero(self):
        self.assertEqual(head_from((320, 240), 150, CENTRE), (0, 0, 0))

    def test_face_moved_left_and_up_is_head_right_and_up(self):
        x, y, z = head_from((320 - 60, 240 - 120), 150, CENTRE)  # one eye gap left, two up: 6.3 cm right, 12.6 up
        self.assertEqual((round(x, 6), round(y, 6), round(z, 6)), (6.3, 12.6, 0))

    def test_bigger_face_is_nearer(self):
        self.assertAlmostEqual(head_from((320, 240), 187.5, CENTRE)[2], 12.6, places=3)  # 25 % bigger: 63 -> 50.4 cm

    def test_smaller_face_is_farther(self):
        self.assertLess(head_from((320, 240), 120, CENTRE)[2], 0)

    def test_focal_length_scales_depth_only(self):
        x1, y1, z1 = head_from((300, 230), 187.5, CENTRE)
        x2, y2, z2 = head_from((300, 230), 187.5, CENTRE, focal=1200)
        self.assertEqual((x1, y1), (x2, y2))
        self.assertAlmostEqual(z2, 2 * z1)


class OneEuroTest(unittest.TestCase):
    def test_first_value_passes_through(self):
        self.assertEqual(OneEuro()([3.0], 0.0).tolist(), [3.0])

    def test_still_head_shake_is_smoothed_and_a_real_move_followed(self):
        f = OneEuro()
        # Still head with a 1 cm shake at 25 frames a second: kept under 0.25 cm ...
        out = [f([(-1) ** k], k * 0.04)[0] for k in range(100)]
        self.assertLess(max(abs(v) for v in out[50:]), 0.25)
        # ... yet a real 10 cm move is followed within half a second.
        out = [f([10.0], 4 + k * 0.04)[0] for k in range(13)]
        self.assertGreater(out[-1], 8)

    def test_same_time_twice_does_not_divide_by_zero(self):
        f = OneEuro()
        f([0.0], 1.0)
        self.assertTrue(np.isfinite(f([5.0], 1.0)).all())


class HeadTrackerTest(unittest.TestCase):
    def calibrated(self, t0=100.0):
        tracker = HeadTracker()
        for k in range(CALIBRATE):
            self.assertIsNone(tracker.step(faces(face()), 640, t0 + k * 0.04))
        return tracker

    def test_prints_nothing_while_calibrating_then_centre_is_zero(self):
        tracker = self.calibrated()
        self.assertEqual(tracker.step(faces(face()), 640, 101.0), {"x": 0.0, "y": 0.0, "z": 0.0})

    def test_a_move_is_rounded_to_a_millimetre(self):
        tracker = self.calibrated()
        out = tracker.step(faces(face(mid_x=320 - 60 / 7)), 640, 101.0)  # first value after calibration: unfiltered
        self.assertEqual(out, {"x": 0.9, "y": 0.0, "z": 0.0})

    def test_the_largest_face_is_the_viewer(self):
        tracker = self.calibrated()
        out = tracker.step(faces(face(mid_x=100, w=80, gap=30), face(mid_x=320 - 60)), 640, 101.0)
        self.assertEqual(out, {"x": 6.3, "y": 0.0, "z": 0.0})

    def test_positions_are_clipped(self):
        tracker = self.calibrated()
        out = tracker.step(faces(face(mid_x=320 + 60 * 40)), 640, 101.0)  # 40 eye gaps: 252 cm
        self.assertEqual(out["x"], -150.0)

    def test_wider_frames_mean_a_longer_focal_length(self):
        near = faces(face(w=187.5))
        a, b = self.calibrated(), self.calibrated()
        self.assertEqual(a.step(near, 640, 101.0)["z"], 12.6)
        self.assertEqual(b.step(near, 1280, 101.0)["z"], 25.2)

    def test_lost_is_said_once_after_the_grace_then_tracking_resumes(self):
        tracker = self.calibrated()
        self.assertIsNone(tracker.step(None, 640, 200.0))  # no face: the grace starts
        self.assertIsNone(tracker.step(faces(), 640, 200.5))  # an empty list counts as no face
        self.assertEqual(tracker.step(None, 640, 200.7), {"lost": True})
        self.assertIsNone(tracker.step(None, 640, 205.0))  # said once
        self.assertEqual(set(tracker.step(faces(face()), 640, 205.1)), {"x", "y", "z"})

    def test_a_face_within_the_grace_cancels_lost(self):
        tracker = self.calibrated()
        tracker.step(None, 640, 200.0)
        tracker.step(faces(face()), 640, 200.3)
        self.assertIsNone(tracker.step(None, 640, 200.7))  # the grace starts again

    def test_no_face_before_calibration_is_also_lost(self):
        tracker = HeadTracker()
        tracker.step(None, 640, 10.0)
        self.assertEqual(tracker.step(None, 640, 11.0), {"lost": True})


if __name__ == "__main__":
    unittest.main()
