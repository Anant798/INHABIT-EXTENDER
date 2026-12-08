// Generated from schema/layout/room.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. The room's size from an uploaded floor plan, or null for the room as built. From a client: the upload's result, checked by the visitor; it replaces the layout with the door's move. From the server, to every client: after a room message and after end-session (null), sizes rounded to whole mm. Not undone. Extra fields from a client are ignored.
 */
export interface RoomMessage {
  type: "room";
  room: null | RoomSize;
}
/**
 * Inside width and depth and ceiling height, mm, within what the 3D room can be stretched to.
 */
export interface RoomSize {
  w: number;
  d: number;
  h: number;
  /**
   * Where the door is; absent or null: where it was built.
   */
  door?: null | RoomDoor;
}
export interface RoomDoor {
  wall: "S" | "N" | "W" | "E";
  /**
   * The door's middle, mm from the wall's west / south end.
   */
  at: number;
}
