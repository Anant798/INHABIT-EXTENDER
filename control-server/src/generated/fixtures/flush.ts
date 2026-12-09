// Generated from schema/fixtures/flush.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. Flush the commode: a moment, not a state. From a client: flush; from the server, to every client, as it came. The commodes' lids are closed, so it is only heard: the TV page plays its sound (Unreal shows nothing). Extra fields from a client are ignored, and not passed on.
 */
export interface FlushMessage {
  type: "flush";
}
