"""Millimetres for the floor-plan reader: the "1:N" scale note and the dimension numbers written on a PDF, and the
pair of numbers that fits the room's width and depth. Pure (text and numbers in), unit-tested (test_plan_scale.py).
"""

import re


def numbers_in(text):
    """The numbers on the drawing that could be a room's dimension in mm (3 to 5 digits, 500..20000)."""
    return [int(n) for n in re.findall(r"(?<![\d.])(\d{3,5})(?![\d.])", text) if 500 <= int(n) <= 20000]


def scale_note(text, dpi):
    """A "1:N" note -> (mm per pixel of a page rendered at dpi, how it was found), else None."""
    m = re.search(r"\b1\s*:\s*(\d{1,4})\b", text)
    if not m:
        return None
    n = int(m.group(1))
    return 25.4 / dpi * n, f"the scale note 1:{n} on the PDF"


def fit_numbers(numbers, wpx, dpx):
    """mm per pixel from the dimension numbers: the pair (width, depth) whose ratio matches the room's.
    -> (relative error, mm per pixel, width number, depth number) or None."""
    best = None
    for a in numbers:
        for b in numbers:
            k1, k2 = a / wpx, b / dpx
            err = abs(k1 - k2) / max(k1, k2)
            if err < 0.04 and (best is None or err < best[0]):
                best = (err, (k1 + k2) / 2, a, b)
    return best
