// Head tracking with this screen's own camera: the room moves with the viewer's head. The button shows what the
// server says (on, off, or the tracker's error); off from anywhere switches this screen's camera off.
import { useCallback, useEffect, useRef } from "react";
import { useConnection, useRoom, useRoomStore } from "../../core/context";
import { startCameraFrames, type CameraFrames, type StartCamera } from "./camera-frames";

export function useHeadTracking(start: StartCamera = startCameraFrames) {
  const connection = useConnection();
  const store = useRoomStore();
  const { headtrack } = useRoom();
  const camera = useRef<CameraFrames | null>(null);

  // Every headtrack message that says off (here or from anywhere else) puts the camera light out.
  useEffect(() => {
    if (headtrack.on) return;
    camera.current?.stop();
    camera.current = null;
  }, [headtrack.on, headtrack.seq]);
  useEffect(() => () => camera.current?.stop(), []);

  const toggle = useCallback(async () => {
    if (!connection.isOpen()) return;
    if (store.getState().headtrack.on) {
      connection.send({ type: "headtrack", on: false });
      return;
    }
    try {
      camera.current = await start(connection);
    } catch {
      store.apply({ type: "headtrack", on: false, error: "no camera allowed" });
      return;
    }
    connection.send({ type: "headtrack", on: true });
  }, [connection, store, start]);

  return { on: headtrack.on, error: headtrack.error, toggle };
}

export function HeadTrackButton({ on, error, onToggle }: { on: boolean; error?: string; onToggle: () => void }) {
  return (
    <button
      id="headTrack"
      type="button"
      aria-pressed={on}
      title="The room moves with your head, seen by this screen's own camera (H). Sit still when turning it on: that is the centre."
      onClick={onToggle}
    >
      {on ? "Head tracking on" : error ? `Head tracking: ${error}` : "Head tracking"}
    </button>
  );
}
