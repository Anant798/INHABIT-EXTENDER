"""Tests for read_plan.read(), end to end with a stand-in segmenter (no torch) on a drawn test plan, and the
image path of plan_load.load(). Run: see README.md (Python tests)."""

import base64
import os
import sys
import tempfile
import types
import unittest
from unittest import mock

import cv2
import numpy as np
import read_plan
from plan_load import load
from test_helpers import MM_PER_PX, drawn_plan


class ReadTest(unittest.TestCase):
    def setUp(self):
        self.gray, self.mask = drawn_plan()
        self.img = cv2.cvtColor(self.gray, cv2.COLOR_GRAY2BGR)
        # The segmenter, stood in: loads nothing, labels every drawing with the test plan's mask.
        self.model = types.SimpleNamespace(
            load_model=mock.Mock(return_value="model"), predict=mock.Mock(side_effect=lambda _m, _img: self.mask)
        )
        patcher = mock.patch.dict(sys.modules, {"xplor_predict": self.model})
        patcher.start()
        self.addCleanup(patcher.stop)

    def read(self, loaded):
        with mock.patch.object(read_plan, "load", return_value=loaded):
            return read_plan.read("plan.pdf", "best.pt")

    def test_a_scaled_plan_gives_size_door_scale_and_preview(self):
        out = self.read((self.img, MM_PER_PX, "the scale note 1:25 on the PDF", []))
        self.assertEqual(
            {k: v for k, v in out.items() if k != "preview"},
            {
                "w": 7200,
                "d": 4700,
                "door": {"wall": "S", "at": 2850, "width": 1000, "model": True},
                "scale": "the scale note 1:25 on the PDF",
            },
        )
        self.model.load_model.assert_called_once_with("best.pt")
        prefix = "data:image/jpeg;base64,"
        self.assertTrue(out["preview"].startswith(prefix))
        jpg = cv2.imdecode(np.frombuffer(base64.b64decode(out["preview"][len(prefix) :]), np.uint8), cv2.IMREAD_COLOR)
        self.assertEqual(jpg.shape, self.img.shape)  # under 700 px: not resized

    def test_without_a_note_the_written_dimensions_set_the_scale(self):
        out = self.read((self.img, None, None, [800, 4700, 7200]))
        self.assertEqual((out["w"], out["d"]), (7200, 4700))
        self.assertEqual(out["scale"], "the dimensions written on the drawing (7200 x 4700)")

    def test_no_scale_is_an_error_asking_for_the_size(self):
        with self.assertRaisesRegex(ValueError, "Type the size in"):
            self.read((self.img, None, None, [1000]))

    def test_no_room_is_an_error(self):
        self.mask = np.zeros_like(self.mask)
        with self.assertRaisesRegex(ValueError, "No room found"):
            self.read((self.img, MM_PER_PX, "x", []))

    def test_a_large_preview_is_shrunk_to_700_px(self):
        big = cv2.resize(self.img, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST)
        self.mask = cv2.resize(self.mask, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST)
        out = self.read((big, MM_PER_PX / 3, "x", []))
        self.assertEqual((out["w"], out["d"]), (7200, 4700))
        jpg = base64.b64decode(out["preview"].split(",", 1)[1])
        self.assertEqual(max(cv2.imdecode(np.frombuffer(jpg, np.uint8), cv2.IMREAD_COLOR).shape[:2]), 700)


class LoadImageTest(unittest.TestCase):
    def test_an_image_has_no_scale_or_numbers(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "plan.PNG")
            cv2.imwrite(path, drawn_plan()[0])
            img, mmpx, how, numbers = load(path)
        self.assertEqual(img.shape, (300, 400, 3))
        self.assertEqual((mmpx, how, numbers), (None, None, []))

    def test_an_unreadable_file_is_an_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "plan.jpg")
            with open(path, "wb") as f:
                f.write(b"not an image")
            with self.assertRaisesRegex(ValueError, "Can't open that file"):
                load(path)


if __name__ == "__main__":
    unittest.main()
