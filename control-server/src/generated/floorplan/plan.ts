// Generated from schema/floorplan/plan.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The 200 reply of POST /floorplan: the room's inside size and its door, read from the uploaded drawing by tools/floorplan/read_plan.py and passed on as it printed it. The page lets the visitor check it, then sends a room message (layout/).
 */
export interface FloorPlan {
  /**
   * Inside width, mm (rounded to 10).
   */
  w: number;
  /**
   * Inside depth, mm (rounded to 10).
   */
  d: number;
  door: null | {
    wall: "S" | "N" | "W" | "E";
    /**
     * mm from the wall's west / south end to the door's middle.
     */
    at: number;
    /**
     * mm.
     */
    width: number;
  };
  /**
   * How millimetres were worked out, in words.
   */
  scale: string;
  /**
   * The drawing with the model's labels over it: a data:image/jpeg;base64 URL.
   */
  preview: string;
}
