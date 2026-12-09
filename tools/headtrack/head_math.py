"""The head tracker's pure part: faces found in a frame (and the time) in, the line to print out. No camera, no
detector, no I/O, so it is unit-tested (test_head_math.py); head_track.py feeds it.

x: head to the viewer's right (+) / left, y: up (+) / down, z: nearer the screen (+) / farther, in cm of real head
movement from where it was when tracking started (that pose is "centre").
"""

import math

import numpy as np

CALIBRATE = 15  # frames averaged for the "centre" pose
EYE_GAP_CM = 6.3  # an adult's distance between the eyes: the ruler that turns pixels into centimetres
FOCAL_PX = 600.0  # a typical webcam (about 56 degrees across), per 640 pixels of width; sets how far the face is
LIMIT_CM = 150
LOST_AFTER_S = 0.6  # no face for this long: say so (once)


def head_from(eyes_mid, face_w, centre, focal=FOCAL_PX):
    """Eye midpoint (px) and face width (px) against the centre pose -> x, y, z in cm, whatever the distance. The
    eye gap measured at the centre pose is the ruler; how big the face is now (about 150 px, so it wobbles far less
    than the 60 px eye gap) says how that ruler has grown or shrunk. The webcam faces the viewer, so a step to
    their right moves their face left in the picture. Distance = focal length x real eye gap / eye gap in px."""
    (cx, cy), (x0, y0, gap0, w0) = eyes_mid, centre
    gap = gap0 * face_w / w0
    cm_per_px = EYE_GAP_CM / gap
    return (-(cx - x0) * cm_per_px, -(cy - y0) * cm_per_px, focal * EYE_GAP_CM * (1 / gap0 - 1 / gap))


class OneEuro:
    """The One Euro filter (Casiez, Roussel, Vogel 2012), per axis: smooths hard while the head is still (no shake)
    and lightly while it moves (no lag). min_cutoff (Hz) sets the stillness, beta how fast it opens up with speed."""

    def __init__(self, min_cutoff=0.7, beta=0.06, d_cutoff=1.0):
        self.min_cutoff, self.beta, self.d_cutoff = min_cutoff, beta, d_cutoff
        self.x = self.dx = self.t = None

    @staticmethod
    def _alpha(cutoff, dt):
        return 1 / (1 + 1 / (2 * math.pi * cutoff * dt))

    def __call__(self, x, t):
        x = np.asarray(x, float)
        if self.t is None:
            self.x, self.dx, self.t = x, np.zeros_like(x), t
            return x
        dt = max(t - self.t, 1e-3)
        self.t = t
        self.dx = self.dx + self._alpha(self.d_cutoff, dt) * ((x - self.x) / dt - self.dx)
        self.x = self.x + self._alpha(self.min_cutoff + self.beta * np.abs(self.dx), dt) * (x - self.x)
        return self.x


class HeadTracker:
    """One tracking run: calibrates the centre pose on the first frames with a face, then turns each frame's faces
    into a head position. step() returns what to print ({"x","y","z"} or {"lost": True}) or None (nothing)."""

    def __init__(self):
        self.samples, self.centre, self.lost_at = [], None, None
        # Nearer / farther comes from the face's size, the noisiest measure: smoothed harder than the other two.
        self.smooth = OneEuro(min_cutoff=np.array([0.7, 0.7, 0.35]))

    def step(self, faces, frame_w, t):
        """faces: YuNet's rows (x, y, w, h, right eye x, y, left eye x, y, ...) or None; frame_w: px; t: seconds."""
        if faces is None or not len(faces):
            if self.lost_at is None:
                self.lost_at = t
            elif t - self.lost_at > LOST_AFTER_S and self.lost_at > 0:  # say so once, after a short grace
                self.lost_at = -1.0
                return {"lost": True}
            return None
        self.lost_at = None
        f = max(faces, key=lambda r: r[2] * r[3])  # the nearest (largest) face is the viewer
        right_eye, left_eye = f[4:6], f[6:8]
        mid, gap = (right_eye + left_eye) / 2, float(np.linalg.norm(right_eye - left_eye))
        if self.centre is None:
            self.samples.append((mid[0], mid[1], gap, float(f[2])))
            if len(self.samples) >= CALIBRATE:
                self.centre = tuple(np.median(np.array(self.samples), axis=0))
            return None
        head = head_from(mid, float(f[2]), self.centre, FOCAL_PX * frame_w / 640)
        out = self.smooth(np.clip(head, -LIMIT_CM, LIMIT_CM), t)
        return {"x": round(float(out[0]), 1), "y": round(float(out[1]), 1), "z": round(float(out[2]), 1)}
