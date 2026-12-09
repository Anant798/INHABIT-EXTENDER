// The snapshot feature's front door: what app.ts may use. Import "../snapshot", never a file inside this folder
// (rules §4.1).
export type { StateMessage } from "../generated/snapshot/state";
export { SnapshotService, type SnapshotSources } from "./snapshot.service";
export { snapshotController, type SnapshotController } from "./snapshot.controller";
export { snapshotRoutes } from "./snapshot.routes";
