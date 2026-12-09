import test from "node:test";
import assert from "node:assert/strict";
import { FixturesSession } from "./fixtures.service";

test("fixtures: the shower and the tap start off, run apart from each other, and are both off after reset", () => {
  const s = new FixturesSession();
  assert.deepEqual(s.running(), { water: false, tap: false, angle: { pitch: 0, yaw: 0 } });
  s.water(true);
  assert.deepEqual(s.running(), { water: true, tap: false, angle: { pitch: 0, yaw: 0 } });
  s.tap(true);
  s.water(false);
  assert.deepEqual(s.running(), { water: false, tap: true, angle: { pitch: 0, yaw: 0 } });
  s.water(true);
  s.aim({ pitch: 12, yaw: -40 });
  s.reset();
  assert.deepEqual(s.running(), { water: false, tap: false, angle: { pitch: 0, yaw: 0 } });
});

test("fixtures: the head's angle, either alone, kept within 30 degrees; aim returns a copy", () => {
  const s = new FixturesSession();
  assert.deepEqual(s.aim({ pitch: 12.34 }), { pitch: 12.3, yaw: 0 });
  const now = s.aim({ yaw: -50 });
  assert.deepEqual(now, { pitch: 12.3, yaw: -30 });
  now.pitch = 0;
  assert.deepEqual(s.running().angle, { pitch: 12.3, yaw: -30 });
});

test("fixtures: running() is a copy, not the session's own state", () => {
  const s = new FixturesSession();
  const r = s.running();
  r.water = true;
  r.angle.pitch = 20;
  assert.equal(s.running().water, false);
  assert.equal(s.running().angle.pitch, 0);
});
