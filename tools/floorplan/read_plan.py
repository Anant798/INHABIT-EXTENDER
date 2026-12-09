"""Reads a one-room floor plan (PDF or image) into the room's inside size and its door, for the control server.
    python read_plan.py <plan.pdf|png|jpg> [model.pt]   -> one line of JSON on stdout
{"w": mm, "d": mm, "door": {"wall": "S|N|W|E", "at": mm from the wall's start (W / S end), "width": mm} | null,
 "scale": "how mm were worked out", "preview": "data:image/jpeg;base64,..." (the drawing, the model's labels over it)}
or {"error": "..."}.

1. The drawing (a PDF's first page, cropped to its linework) goes through XPLOR's trained segmenter
   (xplor_predict.py, best.pt): every pixel labelled background / wall / door / window / room. (plan_load.py)
2. The room is the largest "room" region; its edges are then snapped to the drawn wall faces. (plan_shape.py)
3. The door is the "door" region (leaf + swing) next to a room edge: which wall, where along it, how wide.
4. Millimetres: from a "1:N" scale note in the PDF, else from the dimension numbers written on the drawing
   (the pair that fits the room's width and depth). Heights are never on a plan: the page asks for them.
   (plan_scale.py)
"""

import base64
import json
import os
import sys

import cv2
import numpy as np
from plan_load import load
from plan_scale import fit_numbers
from plan_shape import find_door, room_box, snap

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "xplor-best.pt")
# The preview's colours per class (BGR): background, wall, door, window, room.
PALETTE = np.array([[255, 255, 255], [40, 40, 220], [60, 180, 40], [230, 90, 40], [60, 220, 250]], np.uint8)


def preview(img, mask, box):
    """The drawing with the model's labels over it and the room's box, at most 700 px, as a JPEG data URL."""
    x0, y0, x1, y1 = box
    view = (img * 0.55 + PALETTE[mask] * 0.45).astype(np.uint8)
    cv2.rectangle(view, (x0, y0), (x1, y1), (87, 141, 176), 2)
    s = 700 / max(view.shape[:2])
    if s < 1:
        view = cv2.resize(view, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ok, jpg = cv2.imencode(".jpg", view, [cv2.IMWRITE_JPEG_QUALITY, 80])
    return "data:image/jpeg;base64," + base64.b64encode(jpg).decode()


def read(path, model_path=MODEL):
    import xplor_predict as xp  # torch: loaded only when a plan is read

    img, mmpx, how, numbers = load(path)
    model = xp.load_model(model_path)
    mask = xp.predict(model, img)
    box = room_box(mask)
    if box is None:
        raise ValueError("No room found on the drawing.")
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    x0, y0, x1, y1 = snap(gray, box)
    wpx, dpx = x1 - x0, y1 - y0
    if mmpx is None:
        fit = fit_numbers(numbers, wpx, dpx)
        if fit:
            mmpx, how = fit[1], f"the dimensions written on the drawing ({fit[2]} x {fit[3]})"
    if mmpx is None:
        raise ValueError("No scale on the drawing (no 1:N note and no dimensions that fit). Type the size in.")
    w, d = round(wpx * mmpx / 10) * 10, round(dpx * mmpx / 10) * 10

    door = find_door(mask, gray, (x0, y0, x1, y1), mmpx)
    return {"w": w, "d": d, "door": door, "scale": how, "preview": preview(img, mask, (x0, y0, x1, y1))}


if __name__ == "__main__":
    sys.path.insert(0, HERE)
    try:
        out = read(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else MODEL)
    except Exception as e:  # one JSON line either way: the server shows the message
        out = {"error": str(e)}
    print(json.dumps(out))
