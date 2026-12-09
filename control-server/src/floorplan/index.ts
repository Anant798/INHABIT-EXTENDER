// The floor plan feature's front door: what app.ts may use. Import "../floorplan", never a file inside this folder
// (rules §4.1).
export type { FloorPlan } from "../generated/floorplan/plan";
export type { FloorplanError } from "../generated/floorplan/error";
export { planReader, type PlanReading, type ReadPlan } from "./plan-reader";
export { FloorplanService } from "./floorplan.service";
export { floorplanController, type FloorplanController } from "./floorplan.controller";
export { floorplanRouter } from "./floorplan.routes";
