"""Unit tests for plan_scale.py. Run: see README.md (Python tests)."""

import unittest

from plan_scale import fit_numbers, numbers_in, scale_note


class NumbersInTest(unittest.TestCase):
    def test_keeps_room_sized_whole_numbers(self):
        self.assertEqual(numbers_in("BATHROOM\n2700\n2300 mm\n800"), [2700, 2300, 800])

    def test_ignores_small_huge_and_decimal_numbers(self):
        self.assertEqual(numbers_in("1:25  450  25000  3.1415  12.500  2700.5  123456"), [])


class ScaleNoteTest(unittest.TestCase):
    def test_reads_one_to_n(self):
        mmpx, how = scale_note("Scale 1 : 25 at A4", 150)
        self.assertAlmostEqual(mmpx, 25.4 / 150 * 25)
        self.assertEqual(how, "the scale note 1:25 on the PDF")

    def test_follows_the_render_resolution(self):
        self.assertAlmostEqual(scale_note("1:50", 300)[0], 25.4 / 300 * 50)

    def test_none_without_a_note(self):
        self.assertIsNone(scale_note("2700 x 2300, drawn 12:30", 150))


class FitNumbersTest(unittest.TestCase):
    def test_finds_the_pair_matching_width_and_depth(self):
        self.assertEqual(fit_numbers([800, 2300, 2700], 270, 230), (0.0, 10.0, 2700, 2300))

    def test_takes_the_closest_pair_within_four_percent(self):
        err, mmpx, a, b = fit_numbers([2300, 2650, 2700], 270, 230)
        self.assertEqual((a, b), (2700, 2300))
        self.assertEqual((err, mmpx), (0.0, 10.0))

    def test_none_when_nothing_fits(self):
        self.assertIsNone(fit_numbers([2700, 1000], 270, 230))
        self.assertIsNone(fit_numbers([], 270, 230))


if __name__ == "__main__":
    unittest.main()
