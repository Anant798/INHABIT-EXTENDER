// Generated from schema/view/view.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. What the TV page shows: the live 3D room or the 2D floor plan. From a client: switch; from the server, to every client: after every view message and after end-session ("3d"). Not a design choice, so not undone. Extra fields from a client are ignored.
 */
export interface ViewMessage {
  type: "view";
  mode: "3d" | "plan";
}
