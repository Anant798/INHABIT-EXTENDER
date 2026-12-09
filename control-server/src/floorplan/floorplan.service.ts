// The floor plan feature's work: an uploaded drawing goes to a temporary file, the plan reader reads it, the file
// is removed. The reader, the temporary folder and the file ids are passed in, so tests need no Python.
import * as fs from "fs";
import * as path from "path";
import type { FloorplanError } from "../generated/floorplan/error";
import type { PlanReading, ReadPlan } from "./plan-reader";

export function isUnread(out: PlanReading): out is FloorplanError {
  return Boolean((out as { error?: unknown }).error);
}

export class FloorplanService {
  constructor(
    private readonly read: ReadPlan,
    private readonly tmpDir: string,
    private readonly newId: () => string,
  ) {}

  /** Reads a drawing (`ext`: .pdf, .png or .jpg, from plan-types.ts). */
  async readPlan(body: Buffer, ext: string): Promise<PlanReading> {
    const file = path.join(this.tmpDir, `inhabit-plan-${this.newId()}${ext}`);
    fs.writeFileSync(file, body);
    try {
      return await this.read(file);
    } finally {
      fs.rm(file, () => {});
    }
  }
}
