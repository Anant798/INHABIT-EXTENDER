"""Three sample one-room bathroom floor plans (A4 PDFs, 1:25) for trying the floor-plan upload.
    tools\\bin\\python\\python.exe tools\\floorplan\\make_samples.py   -> docs/sample-plans/*.pdf
Drawn like an architect's sheet: solid walls, a door opening with its swing, inside dimensions in mm,
the room name and a scale note. No heights: those are asked for after the upload.
"""

import math
import os

import fitz  # PyMuPDF

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "docs", "sample-plans")
PT = 72 / 25.4  # points per mm of paper
SCALE = 25  # 1:25

# name, inside width (x), inside depth (y), door wall, door centre from the wall's start (mm), door width
# Doors placed where the Inhabit room's fittings leave them free (north wall: between the WC and the shower).
SAMPLES = [
    ("bathroom-2700x2300", 2700, 2300, "S", 1000, 800),
    ("bathroom-3300x2600", 3300, 2600, "N", 1250, 800),
    ("bathroom-3600x2400", 3600, 2400, "S", 900, 900),
]
WALL = 150  # mm


def make(name, w, d, door_wall, door_c, door_w):
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4 portrait
    k = PT / SCALE  # points per mm of room
    # Room inside's south-west corner on the page (page y grows down; plan y north = up).
    ox = (595 - w * k) / 2
    oy = 842 / 2 + d * k / 2 + 20

    def P(x, y):
        return fitz.Point(ox + x * k, oy - y * k)

    def rect(x0, y0, x1, y1):
        page.draw_rect(fitz.Rect(P(x0, y1), P(x1, y0)), color=(0, 0, 0), fill=(0.1, 0.1, 0.1), width=0)

    t = WALL
    lo, hi = door_c - door_w / 2, door_c + door_w / 2
    walls = {"S": (-t, -t, w + t, 0), "N": (-t, d, w + t, d + t), "W": (-t, 0, 0, d), "E": (w, 0, w + t, d)}
    for side, (x0, y0, x1, y1) in walls.items():
        if side != door_wall:
            rect(x0, y0, x1, y1)
        elif side in "SN":  # the wall either side of the opening
            rect(x0, y0, lo, y1)
            rect(hi, y0, x1, y1)
        else:
            rect(x0, y0, x1, lo)
            rect(x0, hi, x1, y1)
    # Door leaf (open, 90 degrees into the room) and its swing.
    if door_wall in "SN":
        yy = 0 if door_wall == "S" else d
        s = 1 if door_wall == "S" else -1
        hinge, closed, opened = (lo, yy), (hi, yy), (lo, yy + s * door_w)
    else:
        xx = 0 if door_wall == "W" else w
        s = 1 if door_wall == "W" else -1
        hinge, closed, opened = (xx, lo), (xx, hi), (xx + s * door_w, lo)
    page.draw_line(P(*hinge), P(*opened), color=(0, 0, 0), width=2.2)
    a0 = math.atan2(closed[1] - hinge[1], closed[0] - hinge[0])
    a1 = math.atan2(opened[1] - hinge[1], opened[0] - hinge[0])
    pts = [
        P(hinge[0] + door_w * math.cos(a0 + (a1 - a0) * i / 24), hinge[1] + door_w * math.sin(a0 + (a1 - a0) * i / 24))
        for i in range(25)
    ]
    page.draw_polyline(pts, color=(0.35, 0.35, 0.35), width=0.6, dashes="[3 2] 0")

    # Inside dimensions: across the top and down the right, outside the walls.
    def dim(a, b, label, vertical=False):
        page.draw_line(a, b, color=(0.25, 0.25, 0.25), width=0.5)
        for p in (a, b):
            page.draw_line(p + (-3, 3), p + (3, -3), color=(0.25, 0.25, 0.25), width=0.8)
        m = (a + b) / 2
        if vertical:
            page.insert_text(m + (6, 3), label, fontsize=9, color=(0.2, 0.2, 0.2))
        else:
            page.insert_text(m + (-12, -5), label, fontsize=9, color=(0.2, 0.2, 0.2))

    dim(P(0, d + t + 300), P(w, d + t + 300), str(w))
    dim(P(w + t + 300, 0), P(w + t + 300, d), str(d), vertical=True)
    page.insert_text(P(w / 2 - 330, d / 2), "BATHROOM", fontsize=11, color=(0.3, 0.3, 0.3))
    page.insert_text((40, 60), "Bathroom - floor plan", fontsize=16)
    page.insert_text((40, 80), f"Inside {w} x {d} mm. All dimensions in mm.", fontsize=9, color=(0.3, 0.3, 0.3))
    page.insert_text((40, 800), f"SCALE 1:{SCALE} at A4", fontsize=9)
    page.insert_text((420, 800), "Inhabit sample plan", fontsize=9, color=(0.4, 0.4, 0.4))
    path = os.path.join(OUT, f"{name}.pdf")
    doc.save(path)
    return path


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for s in SAMPLES:
        print(make(*s))
