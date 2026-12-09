// Generated from schema/headtrack/headtrack.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. From a client: head tracking on or off; the screen that turns it on becomes the camera owner and sends its webcam frames as binary messages (one JPEG each, at most 2 MB). From the server, to every client: whether tracking is on, after every headtrack message, when the tracker stops and after end-session; with error when the tracker reported one. Extra fields from a client are ignored.
 */
export interface HeadtrackMessage {
  type: "headtrack";
  on: boolean;
  /**
   * From the server only: what the tracker reported (on is then false).
   */
  error?: string;
}
