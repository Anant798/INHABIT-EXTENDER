import test from "node:test";
import assert from "node:assert/strict";
import { ANGLE_LIMIT, STRAIGHT, aim } from "./angle";

test("angle: pitch and yaw, either alone, rounded to 0.1 degree", () => {
  assert.deepEqual(aim(STRAIGHT, { pitch: 12.34 }), { pitch: 12.3, yaw: 0 });
  assert.deepEqual(aim(STRAIGHT, { yaw: -7.06 }), { pitch: 0, yaw: -7.1 });
  assert.deepEqual(aim({ pitch: 5, yaw: -5 }, { pitch: 10 }), { pitch: 10, yaw: -5 });
  assert.deepEqual(aim({ pitch: 5, yaw: -5 }, {}), { pitch: 5, yaw: -5 });
});

test("angle: each kept within 30 degrees either way", () => {
  assert.equal(ANGLE_LIMIT, 30);
  assert.deepEqual(aim(STRAIGHT, { yaw: -50 }), { pitch: 0, yaw: -30 });
  assert.deepEqual(aim(STRAIGHT, { pitch: 99, yaw: 0 }), { pitch: 30, yaw: 0 });
  assert.deepEqual(aim(STRAIGHT, { pitch: -30.04 }), { pitch: -30, yaw: 0 });
});

test("angle: the current angle is not changed in place", () => {
  const now = { pitch: 1, yaw: 2 };
  aim(now, { pitch: 20, yaw: 20 });
  assert.deepEqual(now, { pitch: 1, yaw: 2 });
  assert.deepEqual(STRAIGHT, { pitch: 0, yaw: 0 });
});
