// The view feature's front door: what other features and app.ts may use. Import "../view", never a file inside
// this folder (rules §4.1).
export type { CameraMessage } from "../generated/view/camera";
export type { ViewMessage } from "../generated/view/view";
export { PITCH_MIN, PITCH_MAX, type CameraAngles } from "./camera";
export { ViewSession, type ViewMode } from "./view.service";
export { viewController, type ViewController } from "./view.controller";
export { viewRoutes } from "./view.routes";
