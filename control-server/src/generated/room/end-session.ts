// Generated from schema/room/end-session.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From a client (the TV page): end the visitor's session. Every item goes back to its first option, the undo history and open voice questions are forgotten, the camera, view, plan moves and room size are reset and head tracking turns off; every client then gets session-ended. Extra fields are ignored.
 */
export interface EndSessionMessage {
  type: "end-session";
}
