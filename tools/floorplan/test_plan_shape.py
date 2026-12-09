"""Unit tests for plan_shape.py, on drawn test plans (test_helpers.py). Run: see README.md (Python tests)."""

import unittest

import numpy as np
from plan_shape import DOOR, ROOM, components, find_door, room_box, snap
from test_helpers import MM_PER_PX, X0, X1, Y0, Y1, drawn_plan


class RoomBoxTest(unittest.TestCase):
    def test_the_largest_room_region(self):
        mask = np.zeros((100, 100), np.uint8)
        mask[10:20, 10:20] = ROOM
        mask[40:90, 30:80] = ROOM
        mask[0:5, 0:50] = DOOR
        self.assertEqual(tuple(int(v) for v in room_box(mask)), (30, 40, 80, 90))

    def test_none_without_a_room(self):
        self.assertIsNone(room_box(np.zeros((50, 50), np.uint8)))

    def test_components_are_per_class(self):
        _, mask = drawn_plan()
        self.assertEqual(len(components(mask, ROOM)), 1)
        self.assertEqual(len(components(mask, DOOR)), 1)  # the swing, drawn over the room


class SnapTest(unittest.TestCase):
    def test_moves_the_box_to_the_wall_faces(self):
        gray, mask = drawn_plan()
        self.assertEqual(snap(gray, room_box(mask)), (X0, Y0, X1, Y1))

    def test_keeps_the_box_where_no_wall_is_drawn(self):
        gray = np.full((300, 400), 255, np.uint8)
        self.assertEqual(snap(gray, (60, 60, 340, 240)), (60, 60, 340, 240))


class FindDoorTest(unittest.TestCase):
    room = (X0, Y0, X1, Y1)

    def door(self, **kw):
        gray, mask = drawn_plan(**kw)
        return find_door(mask, gray, self.room, MM_PER_PX)

    def test_a_door_in_the_south_wall(self):
        # 40 px gap starting 94 px from the west face: 1000 mm wide, centred 2850 mm along the wall.
        self.assertEqual(self.door(), {"wall": "S", "at": 2850, "width": 1000, "model": True})

    def test_west_and_east_walls_are_measured_from_the_south(self):
        # Rows 200..229: 14..44 px up from the south face; the centre, 725 mm, rounds to 720 (half to even).
        self.assertEqual(self.door(door=("W", 200, 230)), {"wall": "W", "at": 720, "width": 750, "model": True})
        self.assertEqual(self.door(door=("E", 70, 110))["at"], (Y1 - 90) * MM_PER_PX)

    def test_a_north_door(self):
        self.assertEqual(self.door(door=("N", 300, 330))["wall"], "N")

    def test_without_the_models_door_pixels_the_gap_is_still_found(self):
        self.assertEqual(self.door(door_pixels=False), {"wall": "S", "at": 2850, "width": 1000, "model": False})

    def test_the_opening_the_model_points_at_beats_a_wider_one(self):
        gray, mask = drawn_plan(door=("S", 150, 190))
        gray[Y0 - 6 : Y0, 100:170] = 255  # a wider gap in the north wall, no door pixels there
        self.assertEqual(find_door(mask, gray, self.room, MM_PER_PX)["wall"], "S")
        _, plain = drawn_plan(door=("S", 150, 190), door_pixels=False)
        self.assertEqual(find_door(plain, gray, self.room, MM_PER_PX)["wall"], "N")  # else the widest

    def test_gaps_too_narrow_or_too_wide_are_not_doors(self):
        self.assertIsNone(self.door(door=("S", 150, 160)))  # 250 mm
        self.assertIsNone(self.door(door=("S", 60, 340)))  # 7000 mm

    def test_none_without_an_opening(self):
        self.assertIsNone(self.door(door=None))


if __name__ == "__main__":
    unittest.main()
