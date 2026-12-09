// Runs head tracking's messages: on / off from a screen, its camera frames, a screen leaving. Every screen hears
// whether tracking is on. Listens to the room: end-session turns tracking off.
import type { WebSocket } from "ws";
import type { WsHub } from "../core/ws-hub";
import type { HeadtrackMessage } from "../generated/headtrack/headtrack";
import type { HeadTracker } from "./headtrack.service";

export type HeadtrackController = ReturnType<typeof headtrackController>;

export function headtrackController(tracker: HeadTracker<WebSocket>, hub: Pick<WsHub, "broadcast">) {
  const tell = (msg: HeadtrackMessage | null) => {
    if (msg) hub.broadcast(msg);
  };

  return {
    /** Head tracking's part of the state a screen gets when it connects. */
    state: (): { headtrack: boolean } => {
      return { headtrack: tracker.isOn() };
    },

    // Messages, already checked against their schemas by the hub.
    onHeadtrack: (ws: WebSocket, msg: HeadtrackMessage): void => {
      tell(tracker.turn(msg.on, ws));
    },
    onFrame: (ws: WebSocket, jpeg: Buffer): void => {
      tracker.frame(ws, jpeg);
    },
    onClose: (ws: WebSocket): void => {
      tell(tracker.left(ws));
    },

    // Room event: the visitor's session ended.
    onSessionEnded: (): void => {
      tell(tracker.turn(false));
    },
  };
}
