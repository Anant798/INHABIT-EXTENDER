// Runs the view's messages: changes the session and tells every screen. On the room's session-ended it puts the
// view back and tells the screens (camera, then view).
import type { WebSocket } from "ws";
import type { WsHub } from "../core/ws-hub";
import type { CameraMessage } from "../generated/view/camera";
import type { ViewMessage } from "../generated/view/view";
import type { CameraAngles } from "./camera";
import type { ViewMode, ViewSession } from "./view.service";

export type ViewController = ReturnType<typeof viewController>;

export function viewController(session: ViewSession, hub: Pick<WsHub, "broadcast">) {
  const tellCamera = () => hub.broadcast({ type: "camera", ...session.camera() } satisfies CameraMessage);
  const tellView = () => hub.broadcast({ type: "view", mode: session.mode() } satisfies ViewMessage);

  return {
    /** The view's part of the state a screen gets when it connects. */
    state: (): { camera: CameraAngles; view: ViewMode } => {
      return { camera: session.camera(), view: session.mode() };
    },

    // Messages, already checked against their schemas by the hub.
    onCamera: (_ws: WebSocket, msg: CameraMessage): void => {
      session.look({ yaw: msg.yaw, pitch: msg.pitch });
      tellCamera();
    },
    onView: (_ws: WebSocket, msg: ViewMessage): void => {
      session.show(msg.mode);
      tellView();
    },

    // Room event: the visitor's session ended.
    onSessionEnded: (): void => {
      session.reset();
      tellCamera();
      tellView();
    },
  };
}
