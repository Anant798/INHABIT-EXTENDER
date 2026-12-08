import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { validate } from "../core/validate";
import { appVersion, createHealthService } from "./health.service";

test("health: ok, the version given, and whole seconds since start from the clock given", () => {
  let now = 1_000_000;
  const service = createHealthService({ version: "9.9.9", now: () => now });
  assert.deepEqual(service.check(), { status: "ok", version: "9.9.9", uptime: 0 });
  now += 61_999;
  assert.deepEqual(service.check(), { status: "ok", version: "9.9.9", uptime: 61 });
  validate("health/health.schema.json", service.check(), "health reply");
});

test("health: a clock that steps back never gives a negative uptime", () => {
  let now = 5_000;
  const service = createHealthService({ version: "1", now: () => now });
  now = 1_000;
  assert.equal(service.check().uptime, 0);
});

test("appVersion: the control server's package.json version; refuses a file without one", (t) => {
  assert.match(appVersion(), /^\d+\.\d+\.\d+/);
  const file = path.join(os.tmpdir(), `inhabit-pkg-${process.pid}.json`);
  t.after(() => fs.rmSync(file, { force: true }));
  fs.writeFileSync(file, JSON.stringify({ name: "x" }));
  assert.throws(() => appVersion(file), /has no version/);
});
