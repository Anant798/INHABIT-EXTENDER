// The plan reader as a child process: tools/floorplan/read_plan.py (XPLOR's segmenter, needs Python with torch)
// on one file, about 15 s. It prints one JSON line: the room (FloorPlan) or {"error": ...}. floorplan.service.ts
// gets this as a ReadPlan, so its tests run without Python.
import { execFile } from "child_process";
import * as path from "path";
import type { FloorPlan } from "../generated/floorplan/plan";
import type { FloorplanError } from "../generated/floorplan/error";

/** What the reader made of a drawing: the room, or why it couldn't be read; passed on as it printed it. */
export type PlanReading = FloorPlan | FloorplanError;

/** Never rejects: a reader that didn't run answers {"error": ...} too. */
export type ReadPlan = (file: string) => Promise<PlanReading>;

export function planReader(python: string, toolsDir: string): ReadPlan {
  return (file) =>
    new Promise((resolve) => {
      execFile(
        python,
        ["-W", "ignore", path.join(toolsDir, "floorplan", "read_plan.py"), file],
        { timeout: 120_000, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
        (err, stdout) => {
          try {
            resolve(JSON.parse(stdout.trim().split("\n").pop() || "") as PlanReading); // passed on unchecked, as before
          } catch {
            resolve({
              error: err
                ? `The plan reader didn't run (${err.message.split("\n")[0]})`
                : "The plan reader gave no answer.",
            });
          }
        },
      );
    });
}
