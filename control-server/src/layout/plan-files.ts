// The plan's code and geometry, read from the pages' assets so the 2D plan and the 3D room can't disagree:
// tablet/assets/plan.js (run in a sandbox; only its window.InhabitPlan is kept), plan.json (the room as
// exported by blender/export_room.py) and lights.json (where build_level.py put the room's lights).
import * as fs from "fs";
import * as path from "path";
import * as vm from "vm";
import type { Layout, PlanOffset } from "../generated/layout/layout";
import type { RoomDoor, RoomSize } from "../generated/layout/room";
import type { PlanMove } from "./moves";

/** The part of plan.js the server uses. */
export interface PlanCode {
  moves3d(plan: unknown, choices: object, layout: Layout): PlanMove[];
  resize(plan: unknown, size: RoomSize): unknown;
  doorLayout(plan: unknown, door: RoomDoor): PlanOffset;
}

/** The plan's code (null if plan.js defines none) and the plan, resized to the room when one is given. */
export type PlanSource = (room: RoomSize | null) => { code: PlanCode | null; plan: unknown };

export function planFiles(assetsDir: string): PlanSource {
  let code: PlanCode | null = null; // read once: a new plan.js needs a restart, as before
  return (room) => {
    if (!code) {
      const sandbox: { window: { InhabitPlan?: PlanCode } } = { window: {} };
      vm.runInNewContext(fs.readFileSync(path.join(assetsDir, "plan.js"), "utf8"), sandbox);
      code = sandbox.window.InhabitPlan ?? null;
    }
    const plan = JSON.parse(fs.readFileSync(path.join(assetsDir, "plan.json"), "utf8")) as Record<string, unknown>; // re-read: a new export shows at once
    // The 3D room's lights go with a resized room.
    try {
      plan.lights = JSON.parse(fs.readFileSync(path.join(assetsDir, "lights.json"), "utf8")) as unknown;
    } catch {
      /* none: lights stay */
    }
    return { code, plan: room && code ? code.resize(plan, room) : plan };
  };
}
