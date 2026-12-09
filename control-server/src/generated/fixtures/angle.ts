// Generated from schema/fixtures/angle.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. The shower head's angle, in degrees from how it was placed; either angle may come alone (one slider moved). From the server, to every client (after every angle message and after end-session, straight): both angles, each kept to -30..30 and rounded to 0.1. Unreal turns the head about the end of its arm, and the water turns with it. Not a design choice, so not undone. Extra fields from a client are ignored.
 */
export type AngleMessage = (
  | {
      pitch: unknown;
    }
  | {
      yaw: unknown;
    }
) & {
  type: "angle";
  /**
   * Tilt, degrees, up +. The server keeps it to -30 .. 30.
   */
  pitch?: number;
  /**
   * Swivel about the vertical, degrees, the room's right as seen from the shower +. The server keeps it to -30 .. 30.
   */
  yaw?: number;
};
