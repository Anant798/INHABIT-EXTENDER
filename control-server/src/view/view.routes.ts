// The view's entry points: the camera and view messages, each checked against its schema in schema/view/ by the
// hub before the controller runs. No HTTP routes.
import type { WsHub } from "../core/ws-hub";
import type { CameraMessage } from "../generated/view/camera";
import type { ViewMessage } from "../generated/view/view";
import type { ViewController } from "./view.controller";

export function viewRoutes(controller: ViewController, hub: WsHub): void {
  hub.on<CameraMessage>("camera", controller.onCamera, "view/camera.schema.json");
  hub.on<ViewMessage>("view", controller.onView, "view/view.schema.json");
}
