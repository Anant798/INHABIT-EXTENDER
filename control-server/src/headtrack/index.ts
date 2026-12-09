// The head tracking feature's front door: what other features and app.ts may use. Import "../headtrack", never a
// file inside this folder (rules §4.1).
export type { HeadMessage } from "../generated/headtrack/head";
export type { HeadtrackMessage } from "../generated/headtrack/headtrack";
export { launchTracker, type LaunchTracker, type Tracker, type TrackerEvents } from "./tracker-process";
export { HeadTracker } from "./headtrack.service";
export { headtrackController, type HeadtrackController } from "./headtrack.controller";
export { headtrackRoutes } from "./headtrack.routes";
