// Head tracking's work: one tracker process at a time, fed by the camera of the screen that turned it on (its
// owner) and by no other. Plain values in and out: the owner is whatever identifies a screen (a socket, in
// app.ts), the process comes from `launch`, and what the tracker reports on its own (head positions, stopping) goes
// to `tell`, so tests need neither Python nor sockets.
import type { Logger } from "../core/logger";
import type { HeadMessage } from "../generated/headtrack/head";
import type { HeadtrackMessage } from "../generated/headtrack/headtrack";
import { MAX_FRAME, encodeFrame, trackerLine } from "./tracker-lines";
import type { LaunchTracker, Tracker } from "./tracker-process";

export class HeadTracker<Owner> {
  private tracker: Tracker | null = null;
  private owner: Owner | null = null;
  private busy = false; // the tracker still has frames to read: drop new ones rather than queue them (no lag)

  constructor(
    private readonly launch: LaunchTracker,
    private readonly tell: (msg: HeadMessage | HeadtrackMessage) => void,
    private readonly log: Logger,
  ) {}

  isOn(): boolean {
    return this.tracker !== null;
  }

  /** Turns tracking on (for `owner`, who takes over the camera if it is already on) or off. Returns the message
   *  for every screen, or null while the tracker is being stopped: it tells everyone when it has exited. */
  turn(on: boolean, owner: Owner | null = null): HeadtrackMessage | null {
    if (on && this.tracker && owner) this.owner = owner; // another screen takes over the camera
    if (on && !this.tracker) {
      this.owner = owner;
      const t: Tracker = this.launch({
        line: (l) => {
          const out = trackerLine(l);
          if (!out) return;
          if (out.error) this.log.warn({ reason: out.error }, "Head tracker reported an error");
          this.tell(out.message);
        },
        drain: () => {
          this.busy = false;
        },
        exit: () => this.stopped(t),
        // A tracker that can't start never exits (Node reports only the error): it counts as stopped.
        error: (e) => {
          this.log.warn({ err: e }, "Can't start the head tracker");
          this.stopped(t);
        },
      });
      this.tracker = t;
      this.busy = false;
    } else if (!on && this.tracker) {
      this.tracker.kill(); // its exit resets everyone
      return null;
    }
    return { type: "headtrack", on: this.tracker !== null };
  }

  /** Tracker `t` has gone: tracking is off and every screen goes back to the still view. Once only, and only for
   *  the current tracker (a stopped one's late exit changes nothing). */
  private stopped(t: Tracker): void {
    if (this.tracker !== t) return;
    this.tracker = null;
    this.owner = null;
    this.tell({ type: "head", x: 0, y: 0, z: 0 }); // back to the still view
    this.tell({ type: "headtrack", on: false });
  }

  /** A camera frame (JPEG) from `from`: passed on only from the owner, while the tracker keeps up. */
  frame(from: Owner, jpeg: Buffer): void {
    if (!this.tracker || from !== this.owner || this.busy || jpeg.length > MAX_FRAME) return;
    this.busy = !this.tracker.write(encodeFrame(jpeg));
  }

  /** A screen left: if it was the owner, its camera went with it and tracking goes off (as turn(false)). */
  left(who: Owner): HeadtrackMessage | null {
    return who === this.owner ? this.turn(false) : null;
  }
}
