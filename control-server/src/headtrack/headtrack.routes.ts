// Head tracking's entry points, all on the WebSocket: the headtrack message (checked against
// schema/headtrack/headtrack.schema.json by the hub), binary camera frames, and a screen leaving. No HTTP routes.
import type { WsHub } from "../core/ws-hub";
import type { HeadtrackMessage } from "../generated/headtrack/headtrack";
import type { HeadtrackController } from "./headtrack.controller";

export function headtrackRoutes(controller: HeadtrackController, hub: WsHub): void {
  hub.on<HeadtrackMessage>("headtrack", controller.onHeadtrack, "headtrack/headtrack.schema.json");
  hub.onBinary(controller.onFrame); // a camera frame for head tracking
  hub.onClose(controller.onClose); // its camera went with it
}
