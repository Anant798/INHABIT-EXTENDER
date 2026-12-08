// Generated from schema/common/ws-error.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Sent over the WebSocket to the sender only, when its message was refused. Nothing changes in the room. With bad_command, "received" is the refused message as received (any JSON value).
 */
export interface WsError {
  type: "error";
  /**
   * bad_json: not JSON. bad_command: not a message the server knows, or a bad value. nothing_to_undo: undo with an empty history.
   */
  reason: "bad_json" | "bad_command" | "nothing_to_undo";
  received?: unknown;
}
