// Generated from schema/headtrack/head.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From the server, to every client, about 25 a second while head tracking is on: cm of real head movement from the starting pose (x right, y up, z nearer), rounded to 0.1, as tools/headtrack/head_track.py prints it. lost: no face, the view holds. x, y, z all 0 when tracking stops. Unreal moves its camera with the head.
 */
export type HeadMessage = {
  type: "head";
  x?: number;
  y?: number;
  z?: number;
  lost?: true;
} & (
  | {
      x: unknown;
      y: unknown;
      z: unknown;
    }
  | {
      lost: unknown;
    }
);
