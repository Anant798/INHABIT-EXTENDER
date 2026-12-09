import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { FloorplanService } from "./floorplan.service";
import type { PlanReading } from "./plan-reader";

const ROOM: PlanReading = {
  w: 3300,
  d: 2600,
  door: { wall: "N", at: 1250, width: 800 },
  scale: "the scale note 1:50",
  preview: "data:image/jpeg;base64,AA==",
};

test("floorplan service: the drawing is read from a temporary file, which is removed after", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let seen: { file: string; body: string } | null = null;
  const service = new FloorplanService(
    async (file) => {
      seen = { file, body: fs.readFileSync(file, "utf8") };
      return ROOM;
    },
    dir,
    () => "id1",
  );
  assert.deepEqual(await service.readPlan(Buffer.from("%PDF"), ".pdf"), ROOM);
  assert.deepEqual(seen, { file: path.join(dir, "inhabit-plan-id1.pdf"), body: "%PDF" });
  await new Promise((r) => setTimeout(r, 50)); // removal doesn't hold up the reply
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("floorplan service: the file is removed when the reader fails too", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const service = new FloorplanService(
    async () => {
      throw new Error("boom");
    },
    dir,
    () => "id2",
  );
  await assert.rejects(service.readPlan(Buffer.from("x"), ".png"), /boom/);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(fs.readdirSync(dir), []);
});
