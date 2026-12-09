// Moves on the 2D plan, for the 3D room, the pure rule: the plan's own code (tablet/assets/plan-core.js) works out
// where every object goes as a 2D affine placement in plan mm; this turns each into an Unreal placement: cm, Y
// flipped (as build_level.py's ue()), a turn about the vertical (yaw) and a stretch (the shower glass and tray).
import type { Category } from "../catalogue";
import type { UnrealMove } from "../generated/layout/moves";

/** One placement from plan-core.js's moves3d(): the matrix [a b; c d] and the offset (mm, y north); wall blocks also
 *  have a height offset and stretch. */
export type PlanMove = {
  objects: string[];
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
  tz?: number;
  sz?: number;
};

/** The items whose models stand where the plan moved them: a new model must be placed again. */
export const MOVING: readonly Category[] = ["tap", "commode", "washbasin", "showerhead"];

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function toUnrealMove(m: PlanMove): UnrealMove {
  return {
    objects: m.objects.map((n) => n.split(".").join("_")), // Unreal names assets with _ for . (SM_TowelBar_Post_0.18)
    x: r2(m.tx / 10),
    y: r2(-m.ty / 10), // plan mm (y north) -> Unreal cm (y flipped)
    yaw: r2((Math.atan2(-m.c, m.a) * 180) / Math.PI), // a quarter turn clockwise on the plan = yaw +90
    sx: r3(Math.hypot(m.a, m.c)),
    // A mirror (a door hinged on its other side) is a negative stretch across.
    sy: ((Math.sign(m.a * m.d - m.b * m.c) || 1) * Math.round(Math.hypot(m.b, m.d) * 1000)) / 1000,
    // Wall blocks (the engine's 1 m cube) also sit and stretch in height.
    ...(m.tz !== undefined ? { z: r2(m.tz / 10), sz: r3(m.sz ?? 1) } : {}),
  };
}
