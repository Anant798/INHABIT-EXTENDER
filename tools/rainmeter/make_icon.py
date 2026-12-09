"""Inhabit's launcher icon for the Verticons Rainmeter skin: a white disc with the arch-door mark cut out (the panel's
glass shows through, like the skin's other icons) and the door handle as a coral dot, the desktop's accent colour.
    python make_icon.py <out.png>     -> 240 x 240 RGBA
"""

import sys

import cv2
import numpy as np

S = 4  # drawn 4x, then scaled down: smooth edges
N = 240 * S
CORAL = (95, 106, 238)  # BGR of #EE6A5F, the dot in "sun." and "november." on the desktop


def mask():
    return np.zeros((N, N), np.uint8)


disc = mask()
cv2.circle(disc, (N // 2, N // 2), N // 2 - S, 255, -1, cv2.LINE_AA)

# The mark (logo.svg: arch M30 110 V52 A30 30 0 0 1 90 52 V110, centre line x=60 from 52 to 110, handle at 50,84),
# scaled so its 60 x 88 box sits centred in the disc.
k = 1.32 * S
ox, oy = N / 2 - 60 * k, N / 2 - 66 * k


def P(x, y):
    return (int(round(ox + x * k)), int(round(oy + y * k)))


glyph = mask()
w_out, w_in = 19 * S, 8 * S  # stroke weights (px at 240) like the skin's other glyphs
cv2.ellipse(glyph, P(60, 52), (int(30 * k), int(30 * k)), 0, 180, 360, 255, w_out, cv2.LINE_AA)
for x in (30, 90):
    cv2.line(glyph, P(x, 52), P(x, 110), 255, w_out, cv2.LINE_AA)
    cv2.circle(glyph, P(x, 110), w_out // 2, 255, -1, cv2.LINE_AA)  # round ends
cv2.line(glyph, P(60, 52), P(60, 110), 255, w_in, cv2.LINE_AA)
for y in (52, 110):
    cv2.circle(glyph, P(60, y), w_in // 2, 255, -1, cv2.LINE_AA)
dot = mask()
cv2.circle(dot, P(48, 84), int(6.5 * k), 255, -1, cv2.LINE_AA)

alpha = np.clip(disc.astype(int) - glyph.astype(int), 0, 255).astype(np.uint8)
img = np.zeros((N, N, 4), np.uint8)
img[..., :3] = 255
img[..., 3] = alpha
d = dot.astype(float)[..., None] / 255
img[..., :3] = (img[..., :3] * (1 - d) + np.array(CORAL) * d).astype(np.uint8)
img[..., 3] = np.maximum(img[..., 3], dot)
out = cv2.resize(img, (240, 240), interpolation=cv2.INTER_AREA)
cv2.imwrite(sys.argv[1], out)
print("icon", sys.argv[1])
