# /// script
# requires-python = "==3.12.*"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.1.0.95"]
# ///
"""The Python tools' unit tests (stdlib unittest): the head tracker's maths and the floor-plan reader's pure parts.
    uv run tools/run_python_tests.py      (from the repo root; uv fetches the pinned numpy and OpenCV above)
No torch, PyMuPDF, models or camera needed: the segmenter is stood in, plans are drawn by the tests.
"""

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDERS = ["headtrack", "floorplan"]

if __name__ == "__main__":
    suite = unittest.TestSuite()
    for folder in FOLDERS:
        start = os.path.join(HERE, folder)
        suite.addTests(unittest.defaultTestLoader.discover(start, top_level_dir=start))
    result = unittest.TextTestRunner(verbosity=1).run(suite)
    sys.exit(0 if result.wasSuccessful() else 1)
