// Generated from schema/layout/moves.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From the server, to every client (Unreal applies it; the pages ignore it): where every object of every model stands in the 3D room, worked out from tablet/assets/plan-core.js + plan.json. After every layout or room message, after end-session, and after a model change while something is moved. Every mesh actor is built at the origin with its shape in place, so a placement is its whole transform.
 */
export interface MovesMessage {
  type: "moves";
  moves: UnrealMove[];
}
export interface UnrealMove {
  /**
   * Unreal actor names (_ for . in the plan's names).
   */
  objects: string[];
  /**
   * cm, Unreal axes.
   */
  x: number;
  /**
   * cm, Unreal axes (the plan's y flipped).
   */
  y: number;
  /**
   * Degrees about the vertical; a quarter turn clockwise on the plan is +90.
   */
  yaw: number;
  /**
   * Stretch along.
   */
  sx: number;
  /**
   * Stretch across; negative = mirrored (a door hinged on its other side).
   */
  sy: number;
  /**
   * cm up; wall blocks only.
   */
  z?: number;
  /**
   * Stretch in height; wall blocks only.
   */
  sz?: number;
}
