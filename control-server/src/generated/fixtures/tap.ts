// Generated from schema/fixtures/tap.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. The basin tap running or not. From a client: turn it on or off; from the server, to every client: after every tap message and after end-session (off). Unreal plays the baked stream for the chosen tap and basin, the TV page plays its sound. Not a design choice, so not undone. Extra fields from a client are ignored.
 */
export interface TapMessage {
  type: "tap";
  on: boolean;
}
