"""Head tracking for the 3D room's "look through a window" view, from the camera of the device showing the room
(the PC display's page sends its camera's frames; the control server pipes them in here).
    python head_track.py    stdin: frames, each a 4-byte big-endian length + a JPEG
                            stdout: one JSON line per frame: {"x":..,"y":..,"z":..}
x: head to the viewer's right (+) / left, y: up (+) / down, z: nearer the screen (+) / farther, in cm of real
head movement from where it was when tracking started (that pose is "centre"). {"lost":true} when no face is seen
(e.g. standing up out of the picture): the room holds its last view.
OpenCV's YuNet face detector (tools/models/face_detection_yunet_2023mar.onnx) finds the face and both eyes; the
point between the eyes is the head, the distance between them says how near it is (head_math.py). Frames are never
saved. The control server starts and stops this (POST-free: the {"type":"headtrack"} message) and passes positions
on.
"""

import json
import os
import sys
import time

import cv2
import numpy as np
from head_math import HeadTracker

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "face_detection_yunet_2023mar.onnx")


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
    det, size, tracker = None, None, HeadTracker()
    for frame in frames(sys.stdin.buffer):
        if (frame.shape[1], frame.shape[0]) != size:  # the first frame (or the camera changed size)
            size = (frame.shape[1], frame.shape[0])
            det = cv2.FaceDetectorYN.create(MODEL, "", size, 0.7, 0.3, 50)
        _, faces = det.detect(frame)
        out = tracker.step(faces, size[0], time.time())
        if out is not None:
            print(json.dumps(out), flush=True)


if __name__ == "__main__":
    sys.exit(main())
