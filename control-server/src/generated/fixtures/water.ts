// Generated from schema/fixtures/water.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. The shower running or not. From a client: turn it on or off; from the server, to every client: after every water message and after end-session (off). Unreal plays the baked water frames at the chosen shower head, the TV page plays its sound. Not a design choice, so not undone. Extra fields from a client are ignored.
 */
export interface WaterMessage {
  type: "water";
  on: boolean;
}
