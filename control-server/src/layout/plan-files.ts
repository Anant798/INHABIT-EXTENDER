// The plan's maths and geometry, read from the pages' assets so the 2D plan and the 3D room can't disagree:
// tablet/assets/plan-core.js (the maths only; the drawing is in plan.js), plan.json (the room as exported by
// blender/export_room.py) and lights.json (where build_level.py put the room's lights).
import * as fs from "fs";
import * as path from "path";
import * as vm from "vm";
import type { Layout, PlanOffset } from "../generated/layout/layout";
import type { RoomDoor, RoomSize } from "../generated/layout/room";
import type { PlanMove } from "./moves";

/** The part of plan-core.js the server uses. */
export interface PlanCode {
  moves3d(plan: unknown, choices: object, layout: Layout): PlanMove[];
  resize(plan: unknown, size: RoomSize): unknown;
  doorLayout(plan: unknown, door: RoomDoor): PlanOffset;
}

/** The plan's code (null if plan-core.js defines none) and the plan, resized to the room when one is given. */
export type PlanSource = (room: RoomSize | null) => { code: PlanCode | null; plan: unknown };

/** Runs a page script that sets `window.<name>` and returns that, without the page: the script gets its own
 *  `window` object and no module scope (no `require`), in a sandbox. */
export function loadPageScript<T>(file: string, name: string): T | null {
  const sandbox: { window: Record<string, unknown> } = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  return (sandbox.window[name] as T | undefined) ?? null;
}

export function planFiles(assetsDir: string): PlanSource {
  let code: PlanCode | null = null; // read once: a new plan-core.js needs a restart, as before
  return (room) => {
    code ??= loadPageScript<PlanCode>(path.join(assetsDir, "plan-core.js"), "InhabitPlanCore");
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
