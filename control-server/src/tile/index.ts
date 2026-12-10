// The custom wall tile's front door: the phone's Tile studio puts a picture of one tile on every wall. Import
// "../tile", never a file inside this folder (rules §4.1).
export type { TileMessage } from "../generated/tile/tile";
export type { TileUpload } from "../generated/tile/upload";
export { TileSession } from "./tile.service";
export { tileController, type TileController } from "./tile.controller";
export { tileRouter } from "./tile.routes";
