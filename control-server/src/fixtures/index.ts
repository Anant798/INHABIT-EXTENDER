// The fixtures feature's front door: the shower, the basin tap and the flush (the room's running water), and the
// shower head's angle. Import "../fixtures", never a file inside this folder (rules §4.1).
export type { WaterMessage } from "../generated/fixtures/water";
export type { TapMessage } from "../generated/fixtures/tap";
export type { FlushMessage } from "../generated/fixtures/flush";
export type { AngleMessage } from "../generated/fixtures/angle";
export { FixturesSession, type Running } from "./fixtures.service";
export { fixturesController, type FixturesController } from "./fixtures.controller";
export { fixturesRoutes } from "./fixtures.routes";
