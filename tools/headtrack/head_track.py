"""Head tracking for the 3D room's "look through a window" view, from the camera of the device showing the room
(the PC display's page sends its camera's frames; the control server pipes them in here).
    python head_track.py    stdin: frames, each a 4-byte big-endian length + a JPEG
                            stdout: one JSON line per frame: {"x":..,"y":..,"z":..}
x: head to the viewer's right (+) / left, y: up (+) / down, z: nearer the screen (+) / farther, in cm of real
head movement from where it was when tracking started (that pose is "centre"). {"lost":true} when no face is seen
(e.g. standing up out of the picture): the room holds its last view.
OpenCV's YuNet face detector (tools/models/face_detection_yunet_2023mar.onnx) finds the face and both eyes; the
point between the eyes is the head, the distance between them says how near it is. Frames are never saved.
The control server starts and stops this (POST-free: the {"type":"headtrack"} message) and passes positions on.
"""

import json
import math
import os
import sys
import time

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "face_detection_yunet_2023mar.onnx")
CALIBRATE = 15  # frames averaged for the "centre" pose
EYE_GAP_CM = 6.3  # an adult's distance between the eyes: the ruler that turns pixels into centimetres
FOCAL_PX = 600.0  # a typical webcam (about 56 degrees across), per 640 pixels of width; sets how far the face is
LIMIT_CM = 150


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


def frames(stream):
    """JPEG frames from the browser, as the control server passes them on; ends when it closes the pipe."""
    while True:
        head = stream.read(4)
        if len(head) < 4:
            return
        data = stream.read(int.from_bytes(head, "big"))
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if img is not None:
            yield img


def main():
    det, size = None, None
    # Nearer / farther comes from the face's size, the noisiest measure: smoothed harder than left-right and up-down.
    samples, centre, smooth, lost_at = [], None, OneEuro(min_cutoff=np.array([0.7, 0.7, 0.35])), None
    for frame in frames(sys.stdin.buffer):
        if (frame.shape[1], frame.shape[0]) != size:  # the first frame (or the camera changed size)
            size = (frame.shape[1], frame.shape[0])
            det = cv2.FaceDetectorYN.create(MODEL, "", size, 0.7, 0.3, 50)
        _, faces = det.detect(frame)
        if faces is None or not len(faces):
            if lost_at is None:
                lost_at = time.time()
            elif time.time() - lost_at > 0.6 and lost_at > 0:  # say so once, after a short grace
                print(json.dumps({"lost": True}), flush=True)
                lost_at = -1.0
            continue
        lost_at = None
        f = max(faces, key=lambda r: r[2] * r[3])  # the nearest (largest) face is the viewer
        right_eye, left_eye = f[4:6], f[6:8]
        mid, gap = (right_eye + left_eye) / 2, float(np.linalg.norm(right_eye - left_eye))
        if centre is None:
            samples.append((mid[0], mid[1], gap, float(f[2])))
            if len(samples) >= CALIBRATE:
                centre = tuple(np.median(np.array(samples), axis=0))
            continue
        head = head_from(mid, float(f[2]), centre, FOCAL_PX * size[0] / 640)
        out = smooth(np.clip(head, -LIMIT_CM, LIMIT_CM), time.time())
        print(
            json.dumps({"x": round(float(out[0]), 1), "y": round(float(out[1]), 1), "z": round(float(out[2]), 1)}),
            flush=True,
        )


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        c = (320, 240, 60, 150)
        assert head_from((320, 240), 150, c) == (0, 0, 0)
        x, y, z = head_from((320 - 60, 240 - 120), 150, c)  # face one eye gap left, two up: 6.3 cm right, 12.6 cm up
        assert (round(x, 6), round(y, 6), round(z, 6)) == (6.3, 12.6, 0), (x, y, z)
        assert round(head_from((320, 240), 187.5, c)[2], 3) == 12.6  # face 25% bigger: 63 -> 50.4 cm away
        # Still head with a 1 cm shake at 25 frames a second: the filter keeps it under 0.25 cm ...
        f = OneEuro()
        out = [f([(-1) ** k], k * 0.04)[0] for k in range(100)]
        assert max(abs(v) for v in out[50:]) < 0.25, max(abs(v) for v in out[50:])
        # ... yet follows a real 10 cm move within half a second.
        out = [f([10.0], 4 + k * 0.04)[0] for k in range(13)]
        assert out[-1] > 8, out[-1]
        print("ok")
    else:
        sys.exit(main())
