"""Reads a one-room floor plan (PDF or image) into the room's inside size and its door, for the control server.
    python read_plan.py <plan.pdf|png|jpg> [model.pt]   -> one line of JSON on stdout
{"w": mm, "d": mm, "door": {"wall": "S|N|W|E", "at": mm from the wall's start (W / S end), "width": mm} | null,
 "scale": "how mm were worked out", "preview": "data:image/jpeg;base64,..." (the drawing, the model's labels over it)}
or {"error": "..."}.

1. The drawing (a PDF's first page, cropped to its linework) goes through XPLOR's trained segmenter
   (xplor_predict.py, best.pt): every pixel labelled background / wall / door / window / room.
2. The room is the largest "room" region; its edges are then snapped to the drawn wall faces.
3. The door is the "door" region (leaf + swing) next to a room edge: which wall, where along it, how wide.
4. Millimetres: from a "1:N" scale note in the PDF, else from the dimension numbers written on the drawing
   (the pair that fits the room's width and depth). Heights are never on a plan: the page asks for them.
"""

import base64
import json
import os
import re
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "xplor-best.pt")
DPI = 150
WALL, DOOR, ROOM = 1, 2, 4


def load(path):
    """-> (BGR image of the drawing, mm per pixel or None, how, numbers written on it)"""
    if not path.lower().endswith(".pdf"):
        img = cv2.imread(path)
        if img is None:
            raise ValueError("Can't open that file as a PDF or an image.")
        return img, None, None, []
    import fitz  # PyMuPDF

    doc = fitz.open(path)
    if not len(doc):
        raise ValueError("The PDF has no pages.")
    page = doc[0]
    text = page.get_text()
    # The linework's extent (walls, doors, dimension lines), so titles and notes around it are cropped away.
    boxes = [
        d["rect"]
        for d in page.get_drawings()
        if d["rect"].width * d["rect"].height > 0 or d["rect"].width + d["rect"].height > 20
    ]
    clip = page.rect
    if boxes:
        r = fitz.Rect(boxes[0])
        for b in boxes[1:]:
            r |= b
        clip = (r + (-20, -20, 20, 20)) & page.rect
    pix = page.get_pixmap(dpi=DPI, clip=clip, alpha=False)
    img = cv2.cvtColor(np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w, pix.n), cv2.COLOR_RGB2BGR)
    numbers = [int(n) for n in re.findall(r"(?<![\d.])(\d{3,5})(?![\d.])", text) if 500 <= int(n) <= 20000]
    m = re.search(r"\b1\s*:\s*(\d{1,4})\b", text)
    if m:
        n = int(m.group(1))
        return img, 25.4 / DPI * n, f"the scale note 1:{n} on the PDF", numbers
    return img, None, None, numbers


def components(mask, cls):
    n, lab, stats, _ = cv2.connectedComponentsWithStats((mask == cls).astype(np.uint8), 8)
    return [(stats[i], lab == i) for i in range(1, n)]


def snap(gray, box):
    """The room box's edges moved to the drawn wall faces: from inside, the first dark pixels, on many lines."""
    x0, y0, x1, y1 = box
    dark = gray < 110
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
    dark = gray < 110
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


def fit_numbers(numbers, wpx, dpx):
    """mm per pixel from the dimension numbers: the pair (width, depth) whose ratio matches the room's."""
    best = None
    for a in numbers:
        for b in numbers:
            k1, k2 = a / wpx, b / dpx
            err = abs(k1 - k2) / max(k1, k2)
            if err < 0.04 and (best is None or err < best[0]):
                best = (err, (k1 + k2) / 2, a, b)
    return best


def read(path, model_path=MODEL):
    import xplor_predict as xp

    img, mmpx, how, numbers = load(path)
    model = xp.load_model(model_path)
    mask = xp.predict(model, img)
    rooms = components(mask, ROOM)
    if not rooms:
        raise ValueError("No room found on the drawing.")
    st, _ = max(rooms, key=lambda c: c[0][cv2.CC_STAT_AREA])
    box = (st[0], st[1], st[0] + st[2], st[1] + st[3])
    x0, y0, x1, y1 = snap(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), box)
    wpx, dpx = x1 - x0, y1 - y0
    if mmpx is None:
        fit = fit_numbers(numbers, wpx, dpx)
        if fit:
            mmpx, how = fit[1], f"the dimensions written on the drawing ({fit[2]} x {fit[3]})"
    if mmpx is None:
        raise ValueError("No scale on the drawing (no 1:N note and no dimensions that fit). Type the size in.")
    w, d = round(wpx * mmpx / 10) * 10, round(dpx * mmpx / 10) * 10

    door = find_door(mask, cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (x0, y0, x1, y1), mmpx)

    pal = np.array([[255, 255, 255], [40, 40, 220], [60, 180, 40], [230, 90, 40], [60, 220, 250]], np.uint8)  # BGR
    view = (img * 0.55 + pal[mask] * 0.45).astype(np.uint8)
    cv2.rectangle(view, (x0, y0), (x1, y1), (87, 141, 176), 2)
    s = 700 / max(view.shape[:2])
    if s < 1:
        view = cv2.resize(view, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ok, jpg = cv2.imencode(".jpg", view, [cv2.IMWRITE_JPEG_QUALITY, 80])
    return {
        "w": w,
        "d": d,
        "door": door,
        "scale": how,
        "preview": "data:image/jpeg;base64," + base64.b64encode(jpg).decode(),
    }


if __name__ == "__main__":
    sys.path.insert(0, HERE)
    try:
        out = read(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else MODEL)
    except Exception as e:  # one JSON line either way: the server shows the message
        out = {"error": str(e)}
    print(json.dumps(out))
