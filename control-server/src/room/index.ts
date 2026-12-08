// The room feature's front door: what other features and app.ts may use. Import "../room", never a file inside
// this folder (rules §4.1).
export type { Choices } from "../generated/room/choices";
export type { SetMessage } from "../generated/room/set";
export type { Choice } from "./pairing";
export type { RoomEvents } from "./room.events";
export { RoomSession, MAX_HISTORY, type CatalogueView, type Undone } from "./room.service";
export { roomController, type RoomCommands, type RoomController } from "./room.controller";
export { roomRouter } from "./room.routes";
