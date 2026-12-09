import test from "node:test";
import assert from "node:assert/strict";
import { FixturesSession } from "./fixtures.service";

test("fixtures: the shower and the tap start off, run apart from each other, and are both off after reset", () => {
  const s = new FixturesSession();
  assert.deepEqual(s.running(), { water: false, tap: false });
  s.water(true);
  assert.deepEqual(s.running(), { water: true, tap: false });
  s.tap(true);
  s.water(false);
  assert.deepEqual(s.running(), { water: false, tap: true });
  s.water(true);
  s.reset();
  assert.deepEqual(s.running(), { water: false, tap: false });
});

test("fixtures: running() is a copy, not the session's own state", () => {
  const s = new FixturesSession();
  const r = s.running();
  r.water = true;
  assert.equal(s.running().water, false);
});
