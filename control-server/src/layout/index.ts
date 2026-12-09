// The layout feature's front door: what other features and app.ts may use. Import "../layout", never a file
// inside this folder (rules §4.1).
export type { Layout, LayoutMessage, PlanOffset } from "../generated/layout/layout";
export type { MovesMessage, UnrealMove } from "../generated/layout/moves";
export type { RoomDoor, RoomMessage, RoomSize } from "../generated/layout/room";
export { planFiles, type PlanCode, type PlanSource } from "./plan-files";
export { LayoutSession } from "./layout.service";
export { layoutController, type LayoutController, type LayoutState } from "./layout.controller";
export { layoutRoutes } from "./layout.routes";
