// Generated from schema/room/undo.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From a client: revert the last change for everyone (a pairing change reverts both items). With nothing to undo, the sender alone gets {"type":"error","reason":"nothing_to_undo"}. Extra fields are ignored.
 */
export interface UndoMessage {
  type: "undo";
}
