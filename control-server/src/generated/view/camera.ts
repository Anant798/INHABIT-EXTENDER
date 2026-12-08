// Generated from schema/view/camera.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. From a client: look around, in degrees from the camera's placed view; either angle may come alone (one slider moved). From the server, to every client (after every camera message and after end-session): both angles, yaw wrapped into -180..180 and pitch kept to -75..100, rounded to 0.1. Not a design choice, so not undone. Extra fields from a client are ignored.
 */
export type CameraMessage = (
  | {
      yaw: unknown;
    }
  | {
      pitch: unknown;
    }
) & {
  type: "camera";
  /**
   * Turn, degrees, right +. Any angle: the server wraps it (190 = -170).
   */
  yaw?: number;
  /**
   * Tilt, degrees, up +. The server keeps it to -75 (down) .. 100 (up).
   */
  pitch?: number;
};
