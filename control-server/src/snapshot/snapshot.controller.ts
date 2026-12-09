// Sends a screen that has just connected the whole state, once (docs/architecture/command-protocol.md).
import type { WebSocket } from "ws";
import type { WsHub } from "../core/ws-hub";
import type { SnapshotService } from "./snapshot.service";

export type SnapshotController = ReturnType<typeof snapshotController>;

export function snapshotController(service: SnapshotService, hub: Pick<WsHub, "send">) {
  return {
    onConnect: (ws: WebSocket): void => {
      hub.send(ws, service.current());
    },
  };
}
