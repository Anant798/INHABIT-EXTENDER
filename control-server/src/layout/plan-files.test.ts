import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { loadPageScript, planFiles } from "./plan-files";

function tempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-plan-"));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
}

test("loadPageScript: the script's window.<name>, with its own window and no module scope", () => {
  const dir = tempDir({
    "a.js": "(function () { window.Thing = { two: () => 1 + 1, req: typeof require, mod: typeof module }; })();",
  });
  const thing = loadPageScript<{ two(): number; req: string; mod: string }>(path.join(dir, "a.js"), "Thing")!;
  assert.equal(thing.two(), 2);
  assert.deepEqual([thing.req, thing.mod], ["undefined", "undefined"]);
  assert.equal((globalThis as Record<string, unknown>).Thing, undefined); // its window is not the server's global
  assert.equal(loadPageScript(path.join(dir, "a.js"), "Other"), null);
  fs.rmSync(dir, { recursive: true });
});

test("planFiles: the core read once, plan.json re-read every time, the lights added, resized for a room", () => {
  const dir = tempDir({
    "plan-core.js":
      "window.InhabitPlanCore = { resize: (p, s) => ({ ...p, room: s }), moves3d: () => [], doorLayout: () => ({ dx: 0, dy: 0 }) };",
    "plan.json": JSON.stringify({ room: { w: 1 } }),
    "lights.json": JSON.stringify({ L: [1, 2, 3] }),
  });
  const source = planFiles(dir);
  assert.deepEqual(source(null).plan, { room: { w: 1 }, lights: { L: [1, 2, 3] } });
  fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify({ room: { w: 2 } }));
  fs.writeFileSync(path.join(dir, "plan-core.js"), "window.InhabitPlanCore = null;");
  const { code, plan } = source({ w: 3000, d: 2000, h: 2500 });
  assert.ok(code); // still the first core
  assert.equal(JSON.stringify(plan), JSON.stringify({ room: { w: 3000, d: 2000, h: 2500 }, lights: { L: [1, 2, 3] } }));
  fs.rmSync(dir, { recursive: true });
});
