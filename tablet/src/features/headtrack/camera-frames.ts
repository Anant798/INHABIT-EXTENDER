// This screen's camera for head tracking (the TV, laptop or PC showing the room, wherever it is): small JPEG frames
// go to the control server as binary messages, whose tracker finds the face. Frames are skipped while the link is
// still sending earlier ones. Nothing is kept: each frame is sent and dropped.
import type { Connection } from "../../core/connection";

export const FRAME = {
  width: 480,
  height: 360,
  everyMs: 66, // ~15 a second
  quality: 0.7,
  maxBuffered: 100_000, // bytes still queued on the link: skip a frame above this
} as const;

export interface CameraFrames {
  /** Stops sending and switches the camera off (its light goes out). */
  stop(): void;
}

export type StartCamera = (link: Pick<Connection, "isOpen" | "buffered" | "sendBinary">) => Promise<CameraFrames>;

/** Asks for the camera and starts sending. Rejects when the camera isn't allowed or can't start. */
export const startCameraFrames: StartCamera = async (link) => {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: FRAME.width, height: FRAME.height, facingMode: "user" },
    audio: false,
  });
  let timer: number | null = null;
  const stop = () => {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
    for (const track of stream.getTracks()) track.stop();
  };
  try {
    const video = Object.assign(document.createElement("video"), { srcObject: stream, muted: true, playsInline: true });
    await video.play();
    const canvas = Object.assign(document.createElement("canvas"), { width: FRAME.width, height: FRAME.height });
    const g = canvas.getContext("2d");
    timer = window.setInterval(() => {
      if (!g || !link.isOpen() || link.buffered() > FRAME.maxBuffered) return;
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (b) => {
          if (b && timer !== null) link.sendBinary(b);
        },
        "image/jpeg",
        FRAME.quality,
      );
    }, FRAME.everyMs);
  } catch (e) {
    stop();
    throw e;
  }
  return { stop };
};
