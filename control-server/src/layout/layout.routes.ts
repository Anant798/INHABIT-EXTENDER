// The plan's entry points: the layout and room messages, each checked against its schema in schema/layout/ by the
// hub before the controller runs. No HTTP routes.
import type { WsHub } from "../core/ws-hub";
import type { LayoutMessage } from "../generated/layout/layout";
import type { RoomMessage } from "../generated/layout/room";
import type { LayoutController } from "./layout.controller";

export function layoutRoutes(controller: LayoutController, hub: WsHub): void {
  hub.on<LayoutMessage>("layout", controller.onLayout, "layout/layout.schema.json");
  hub.on<RoomMessage>("room", controller.onRoom, "layout/room.schema.json");
}
