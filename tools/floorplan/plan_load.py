"""Opening an uploaded floor plan for the reader: an image as it is, or a PDF's first page rendered and cropped to
its linework, with the scale note and the numbers written on it (plan_scale.py reads those).
"""

import cv2
import numpy as np
from plan_scale import numbers_in, scale_note

DPI = 150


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
    numbers = numbers_in(text)
    scale = scale_note(text, DPI)
    if scale:
        return img, scale[0], scale[1], numbers
    return img, None, None, numbers
