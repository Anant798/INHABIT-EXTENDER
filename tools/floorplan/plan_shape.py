"""The room and its door, from the segmenter's labels and the drawing: pure array maths (numpy, OpenCV's connected
components), unit-tested on drawn test plans (test_plan_shape.py). Pixel positions: x right, y down.
"""

import cv2
import numpy as np

WALL, DOOR, ROOM = 1, 2, 4  # the segmenter's classes (xplor_predict.CLASSES)
DARK = 110  # grey levels below this are drawn linework


def components(mask, cls):
    """The connected regions of one class: [(OpenCV's stats row, boolean mask)]."""
    n, lab, stats, _ = cv2.connectedComponentsWithStats((mask == cls).astype(np.uint8), 8)
    return [(stats[i], lab == i) for i in range(1, n)]


def room_box(mask):
    """The largest "room" region's bounding box (x0, y0, x1, y1), or None if there is none."""
    rooms = components(mask, ROOM)
    if not rooms:
        return None
    st, _ = max(rooms, key=lambda c: c[0][cv2.CC_STAT_AREA])
    return st[0], st[1], st[0] + st[2], st[1] + st[3]


def snap(gray, box):
    """The room box's edges moved to the drawn wall faces: from inside, the first dark pixels, on many lines."""
    x0, y0, x1, y1 = box
    dark = gray < DARK
    res = []
    for horiz in (True, False):
        lo_hits, hi_hits = [], []
        span = (
            range(y0 + (y1 - y0) // 6, y1 - (y1 - y0) // 6, max(1, (y1 - y0) // 30))
            if horiz
            else range(x0 + (x1 - x0) // 6, x1 - (x1 - x0) // 6, max(1, (x1 - x0) // 30))
        )
        for k in span:
            line = dark[k, :] if horiz else dark[:, k]
            mid = (x0 + x1) // 2 if horiz else (y0 + y1) // 2
            lo = np.nonzero(line[:mid])[0]
            hi = np.nonzero(line[mid:])[0]
            if len(lo):
                lo_hits.append(lo[-1] + 1)
            if len(hi):
                hi_hits.append(mid + hi[0])
        # Median over the lines: the door gap and the swing only spoil a few of them.
        res.append(
            (
                int(np.median(lo_hits)) if lo_hits else (x0 if horiz else y0),
                int(np.median(hi_hits)) if hi_hits else (x1 if horiz else y1),
            )
        )
    (sx0, sx1), (sy0, sy1) = res
    return sx0, sy0, sx1, sy1


def find_door(mask, gray, room, mmpx):
    """The door: the model says which wall (its door pixels next to a room edge, often only part of the leaf
    or opening); the gap in that drawn wall gives where and how wide. Positions from the wall's W / S end."""
    x0, y0, x1, y1 = room
    dark = gray < DARK
    probe = max(3, int(60 / mmpx))  # 60 mm into the wall: inside any wall thickness

    def openings(wall):  # light runs (an opening) along the wall, 400..2000 mm long: [(a, b)] in px from its start
        if wall in "SN":
            line = dark[y1 + probe, x0:x1] if wall == "S" else dark[y0 - probe, x0:x1]
        else:
            line = dark[y0:y1, x0 - probe][::-1] if wall == "W" else dark[y0:y1, x1 + probe][::-1]  # from the south
        runs, start = [], None
        for i, v in enumerate(list(line) + [True]):
            if not v and start is None:
                start = i
            elif v and start is not None:
                if 400 <= (i - start) * mmpx <= 2000:
                    runs.append((start, i))
                start = None
        return runs

    # Where the model put door pixels, per wall: (pixel count, their middle along the wall).
    seen = {}
    ys, xs = np.nonzero(mask == DOOR)
    for x, y in zip(xs, ys, strict=False):
        g = {"W": abs(x - x0), "E": abs(x - x1), "N": abs(y - y0), "S": abs(y - y1)}
        wall = min(g, key=g.get)
        if g[wall] * mmpx < 1000 and x0 - probe * 3 <= x <= x1 + probe * 3 and y0 - probe * 3 <= y <= y1 + probe * 3:
            seen.setdefault(wall, []).append(x - x0 if wall in "SN" else y1 - y)
    found = []
    for wall in "SNWE":
        for a, b in openings(wall):
            hits = seen.get(wall, [])
            near = sum(1 for t in hits if a - 30 <= t <= b + 30)
            found.append((near, b - a, wall, a, b))
    if not found:
        return None
    near, _, wall, a, b = max(found)  # the opening the model's door pixels point at (else the widest)
    return {
        "wall": wall,
        "at": round((a + b) / 2 * mmpx / 10) * 10,
        "width": round((b - a) * mmpx / 10) * 10,
        "model": bool(near),
    }
