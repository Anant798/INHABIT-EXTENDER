// The shower head's angle on the phone, under the shower head's card: tilt (down to up) and swivel (left to right),
// each +-30 degrees from how it was placed. Unreal turns the head and the water follows. The sliders send a moment
// after they stop moving, and follow what the server says (a change from another phone shows here too).
import { useEffect, useRef, useState } from "react";
import { useConnection, useRoom } from "../../core/context";

/** Wait after a slider's last move before sending, so a drag sends a few messages, not one per pixel. */
export const SEND_AFTER_MS = 40;

/** The two timers the sliders use; the browser's by default, a test's stand-in in tests. */
export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}

const BROWSER_TIMERS: Timers = {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (t) => window.clearTimeout(t as number),
};

/** "12° up", "5° left", "0°". */
export function angleText(degrees: number, plus: string, minus: string): string {
  return degrees > 0 ? `${degrees}° ${plus}` : degrees < 0 ? `${degrees}° ${minus}` : `${degrees}°`;
}

export function ShowerAngle({ timers = BROWSER_TIMERS }: { timers?: Timers }) {
  const connection = useConnection();
  const { angle } = useRoom();
  const [shown, setShown] = useState(angle);
  const [heard, setHeard] = useState(angle);
  const timer = useRef<unknown>(null);

  // A new angle from the server (this phone's own, another's, the state, end-session): the sliders show it.
  if (heard !== angle) {
    setHeard(angle);
    setShown(angle);
  }
  useEffect(() => () => timers.clearTimeout(timer.current), [timers]);

  const aim = (to: { pitch: number; yaw: number }) => {
    setShown(to);
    timers.clearTimeout(timer.current);
    timer.current = timers.setTimeout(() => connection.send({ type: "angle", ...to }), SEND_AFTER_MS);
  };

  return (
    <div className="studio">
      <h3>
        Angle <small>aim the shower head; the water follows</small>
      </h3>
      <label>
        Tilt <output>{angleText(shown.pitch, "up", "down")}</output>
        <input
          type="range"
          min={-30}
          max={30}
          step={1}
          value={shown.pitch}
          aria-label="Shower head tilt, down to up"
          onChange={(e) => aim({ ...shown, pitch: Number(e.target.value) })}
        />
      </label>
      <label>
        Swivel <output>{angleText(shown.yaw, "right", "left")}</output>
        <input
          type="range"
          min={-30}
          max={30}
          step={1}
          value={shown.yaw}
          aria-label="Shower head swivel, left to right"
          onChange={(e) => aim({ ...shown, yaw: Number(e.target.value) })}
        />
      </label>
      <div className="viewBtns">
        <button type="button" className="pill" onClick={() => aim({ pitch: 0, yaw: 0 })}>
          Straight again
        </button>
      </div>
    </div>
  );
}
