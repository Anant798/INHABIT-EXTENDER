"""Head tracking from the PC's webcam, for the 3D room's "look through a window" view.
    python head_track.py            -> one JSON line per frame on stdout: {"x":..,"y":..,"z":..}
x: head to the viewer's right (+) / left, y: up (+) / down, z: nearer the screen (+) / farther, in cm of real
head movement from where it was when tracking started (that pose is "centre"). {"lost":true} when no face is seen
(e.g. standing up out of the picture): the room holds its last view.
OpenCV's YuNet face detector (tools/models/face_detection_yunet_2023mar.onnx) finds the face and both eyes; the
point between the eyes is the head, the distance between them says how near it is. Frames are never saved or sent.
The control server starts and stops this (POST-free: the {"type":"headtrack"} message) and passes positions on.
"""
import json
import os
import sys
import time

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "face_detection_yunet_2023mar.onnx")
W, H = 640, 480
CALIBRATE = 15  # frames averaged for the "centre" pose
SMOOTH = 0.45  # share of each new reading (the rest is the last value): steadier, slightly later
EYE_GAP_CM = 6.3  # an adult's distance between the eyes: the ruler that turns pixels into centimetres
FOCAL_PX = 600.0  # a typical 640-pixel-wide webcam (about 56 degrees across); sets how far away the face is
LIMIT_CM = 150


def head_from(eyes_mid, eye_gap, centre):
    """Eye midpoint (px) and eye gap (px) against the centre pose -> x, y, z in cm, whatever the distance: the eye
    gap in the picture is the scale. The webcam faces the viewer, so a step to their right moves their face left
    in the picture. Distance from the camera = focal length x real eye gap / eye gap in pixels."""
    (cx, cy), (x0, y0, gap0) = eyes_mid, centre
    cm_per_px = EYE_GAP_CM / eye_gap
    return (-(cx - x0) * cm_per_px, -(cy - y0) * cm_per_px, FOCAL_PX * EYE_GAP_CM * (1 / gap0 - 1 / eye_gap))


def main():
    cam = cv2.VideoCapture(0, cv2.CAP_DSHOW)  # DirectShow: Media Foundation doesn't open this camera
    cam.set(cv2.CAP_PROP_FRAME_WIDTH, W)
    cam.set(cv2.CAP_PROP_FRAME_HEIGHT, H)
    if not cam.isOpened():
        print(json.dumps({"error": "No webcam found (or another program is using it)."}), flush=True)
        return 1
    det = cv2.FaceDetectorYN.create(MODEL, "", (W, H), 0.7, 0.3, 50)
    samples, centre, out, lost_at = [], None, np.zeros(3), None
    while True:
        ok, frame = cam.read()
        if not ok:
            time.sleep(0.02)
            continue
        if frame.shape[1] != W or frame.shape[0] != H:
            frame = cv2.resize(frame, (W, H))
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
            samples.append((mid[0], mid[1], gap))
            if len(samples) >= CALIBRATE:
                centre = tuple(np.median(np.array(samples), axis=0))
            continue
        out = out * (1 - SMOOTH) + np.clip(head_from(mid, gap, centre), -LIMIT_CM, LIMIT_CM) * SMOOTH
        print(json.dumps({"x": round(float(out[0]), 1), "y": round(float(out[1]), 1), "z": round(float(out[2]), 1)}), flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        c = (320, 240, 60)
        assert head_from((320, 240), 60, c) == (0, 0, 0)
        x, y, z = head_from((320 - 60, 240 - 120), 60, c)  # face one eye gap left, two up: 6.3 cm right, 12.6 cm up
        assert (round(x, 6), round(y, 6), round(z, 6)) == (6.3, 12.6, 0), (x, y, z)
        assert round(head_from((320, 240), 75, c)[2], 3) == 12.6  # eyes look 25% further apart: 63 -> 50.4 cm away
        print("ok")
    else:
        sys.exit(main())
