// Looking around from this screen: keeps the angles (as every screen last heard them, plus this screen's own
// turns) and sends the same {"type":"camera"} message as the phone's sliders, at most ~15 a second, so every screen
// stays in step.
import type { Connection } from "../../core/connection";
import type { ServerMessage } from "../../core/messages";
import { turned, type Look } from "./look";

export const SEND_EVERY_MS = 60;

export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
}

export class LookController {
  private view: Look;
  private pending = false;

  constructor(
    private readonly connection: Pick<Connection, "send" | "subscribe">,
    start: Look,
    private readonly timers: Timers = { setTimeout: (fn, ms) => window.setTimeout(fn, ms) },
  ) {
    this.view = { ...start };
  }

  /** Follows the angles the server sends. Returns the unsubscribe. */
  attach(): () => void {
    return this.connection.subscribe((msg: ServerMessage) => {
      if (msg.type === "camera") this.view = { yaw: msg.yaw ?? this.view.yaw, pitch: msg.pitch ?? this.view.pitch };
      if (msg.type === "state" && msg.camera) this.view = { yaw: msg.camera.yaw, pitch: msg.camera.pitch };
    });
  }

  current(): Look {
    return { ...this.view };
  }

  move(dYaw: number, dPitch: number): void {
    this.view = turned(this.view, dYaw, dPitch);
    this.send();
  }

  /** Back to the camera's placed view. */
  home(): void {
    this.view = { yaw: 0, pitch: 0 };
    this.send();
  }

  // The angles as they are when the wait is over, so a fast drag sends its latest position.
  private send(): void {
    if (this.pending) return;
    this.pending = true;
    this.timers.setTimeout(() => {
      this.pending = false;
      this.connection.send({ type: "camera", ...this.view });
    }, SEND_EVERY_MS);
  }
}
