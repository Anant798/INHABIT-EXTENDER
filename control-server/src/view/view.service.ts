// What the screens look at: the camera's look-around angles and whether the TV shows the live 3D room or the
// 2D floor plan. Neither is a design choice, so neither is undone; end-session puts both back. An object, not
// module state, so one server can later hold one room per site (rules §4.1).
import type { ViewMessage } from "../generated/view/view";
import { look, type CameraAngles } from "./camera";

export type ViewMode = ViewMessage["mode"];

export class ViewSession {
  private angles: CameraAngles = { yaw: 0, pitch: 0 };
  private shown: ViewMode = "3d";

  camera(): CameraAngles {
    return { ...this.angles };
  }

  mode(): ViewMode {
    return this.shown;
  }

  /** Turns or tilts the camera (either angle alone); returns where it now points. */
  look(to: { yaw?: number; pitch?: number }): CameraAngles {
    this.angles = look(this.angles, to);
    return this.camera();
  }

  show(mode: ViewMode): void {
    this.shown = mode;
  }

  /** The end of a visitor's session: the placed view, the 3D room. */
  reset(): void {
    this.angles = { yaw: 0, pitch: 0 };
    this.shown = "3d";
  }
}
