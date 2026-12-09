// Generated from schema/layout/layout.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. Positions moved on the 2D floor plan; replaces the whole layout. From a client: the plan screens' moves. From the server, to every client: after a layout or room message and after end-session (empty), offsets rounded to whole mm and a zero turn left out. 2D and the 3D view's spot only (the 3D room is told by moves); not undone. Extra fields from a client are ignored.
 */
export interface LayoutMessage {
  type: "layout";
  layout: Layout;
}
/**
 * Keyed by category or plan item id (doors door-0, door-1; camera moves the 3D view's spot). At most 40 keys of 1-32 letters, digits, _ or -.
 */
export interface Layout {
  [k: string]: PlanOffset;
}
/**
 * How far one thing moved on the plan (mm, x east, y north), and its turn.
 */
export interface PlanOffset {
  dx: number;
  dy: number;
  /**
   * Quarter turns clockwise (a door: its swing). Absent = 0.
   */
  r?: 0 | 1 | 2 | 3;
}
