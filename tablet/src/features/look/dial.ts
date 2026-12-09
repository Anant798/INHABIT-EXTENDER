// Pure rules for the phone's look-around dial and tilt slider: the dial turns all the way round (its top is the room's
// default view), the slider tilts. How a finger's position becomes an angle, and what the dial and slider say.
import { PITCH_MAX, PITCH_MIN } from "./look";

/** The dial's centre in its own drawing (viewBox units). */
export const DIAL_CENTRE = 95;

/** -180..180: 0 is ahead, + is right. */
export function wrap(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

/** The finger's angle round the dial's centre, in degrees from the top, clockwise. */
export function dialAngle(x: number, y: number, box: Pick<DOMRect, "left" | "top" | "width" | "height">): number {
  return (Math.atan2(x - box.left - box.width / 2, -(y - box.top - box.height / 2)) * 180) / Math.PI;
}

/** Arrow keys on the dial: 10 degrees a press. */
export const DIAL_KEYS: Readonly<Record<string, number>> = {
  ArrowRight: 10,
  ArrowUp: 10,
  ArrowLeft: -10,
  ArrowDown: -10,
};

/** What the dial's middle shows ("35° L") and what a screen reader hears. */
export function yawText(yaw: number): { short: string; spoken: string } {
  const d = Math.round(Math.abs(yaw));
  if (d === 0) return { short: "0°", spoken: "facing ahead" };
  const side = yaw < 0 ? "left" : "right";
  return { short: `${d}° ${yaw < 0 ? "L" : "R"}`, spoken: `turned ${d} degrees ${side}` };
}

/** What the slider shows under it ("10° up") and what a screen reader hears. */
export function pitchText(pitch: number): { short: string; spoken: string } {
  const d = Math.round(Math.abs(pitch));
  if (d === 0) return { short: "level", spoken: "level" };
  const way = pitch < 0 ? "down" : "up";
  return { short: `${d}° ${way}`, spoken: `tilted ${d} degrees ${way}` };
}

/** The pitch the slider holds: whole degrees within its range, as a range input keeps its value. */
export function sliderPitch(pitch: number): number {
  return Math.max(PITCH_MIN, Math.min(PITCH_MAX, Math.round(pitch)));
}

/** A tick every 10 degrees round the dial, longer every 90. */
export const DIAL_TICKS = Array.from({ length: 36 }, (_, i) => {
  const a = (i * 10 * Math.PI) / 180;
  const inner = i % 9 === 0 ? 66 : 72;
  const c = DIAL_CENTRE;
  return {
    x1: c + inner * Math.sin(a),
    y1: c - inner * Math.cos(a),
    x2: c + 80 * Math.sin(a),
    y2: c - 80 * Math.cos(a),
    width: i % 9 === 0 ? 2 : 1,
  };
});

/** While dragging: at most one camera message every SEND_GAP_MS, and the last position always follows, AFTER_MS
 * after the last move. (~15 a second.) */
export const SEND_GAP_MS = 66;
export const AFTER_MS = 70;

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}

/** Sends at once when the last send was long enough ago, otherwise a little later (each change resets the wait). */
export class LookThrottle {
  private last = 0;
  private timer: unknown = null;

  constructor(
    private readonly send: () => void,
    private readonly clock: Clock,
  ) {}

  changed(): void {
    this.clock.clearTimeout(this.timer);
    const now = this.clock.now();
    if (now - this.last > SEND_GAP_MS) {
      this.last = now;
      this.send();
    } else this.timer = this.clock.setTimeout(this.send, AFTER_MS);
  }

  /** Nothing more is sent (the page is going). */
  cancel(): void {
    this.clock.clearTimeout(this.timer);
  }
}
