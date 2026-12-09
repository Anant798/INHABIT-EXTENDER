// The snapshot's entry point: a new WebSocket connection. No message comes in, so nothing to validate; what
// goes out is described by schema/snapshot/state.schema.json.
import type { WsHub } from "../core/ws-hub";
import type { SnapshotController } from "./snapshot.controller";

export function snapshotRoutes(controller: SnapshotController, hub: WsHub): void {
  hub.onConnection(controller.onConnect);
}
