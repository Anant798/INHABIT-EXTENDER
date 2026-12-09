// Generated from schema/floorplan/error.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The error replies of POST /floorplan, kept from before the refactor (the phone page shows the sentence; newer routes use common/error.schema.json). 415 "Upload a PDF, PNG or JPEG floor plan."; 413 "That file is over 10 MB."; 422 why the plan couldn't be read (from the plan reader); 500 "internal".
 */
export interface FloorplanError {
  error: string;
}
