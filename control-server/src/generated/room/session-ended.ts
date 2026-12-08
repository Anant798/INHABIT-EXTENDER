// Generated from schema/room/session-ended.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From the server, to every client, last after an end-session (after a set for every item and the camera, view, layout, room and moves resets). Phones switch the microphone off and show "Session ended".
 */
export interface SessionEndedMessage {
  type: "session-ended";
}
