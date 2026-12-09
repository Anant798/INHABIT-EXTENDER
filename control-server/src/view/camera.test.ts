import test from "node:test";
import assert from "node:assert/strict";
import { look, PITCH_MAX, PITCH_MIN } from "./camera";

const still = { yaw: 0, pitch: 0 };

test("camera: yaw goes all the way round, wrapped into -180..180", () => {
  assert.deepEqual(look(still, { yaw: -400 }), { yaw: -40, pitch: 0 });
  assert.deepEqual(look(still, { yaw: 190 }), { yaw: -170, pitch: 0 });
  assert.deepEqual(look(still, { yaw: 180 }), { yaw: -180, pitch: 0 }); // the same direction as 180
  assert.deepEqual(look(still, { yaw: 720 }), { yaw: 0, pitch: 0 });
});

test("camera: pitch is kept to its limits", () => {
  assert.equal(look(still, { pitch: 150 }).pitch, PITCH_MAX);
  assert.equal(look(still, { pitch: -90 }).pitch, PITCH_MIN);
  assert.equal(look(still, { pitch: 30 }).pitch, 30);
});

test("camera: rounded to 0.1 degree; an angle not given stays", () => {
  const now = { yaw: -170, pitch: 12.5 };
  assert.deepEqual(look(now, { yaw: 45.25 }), { yaw: 45.3, pitch: 12.5 });
  assert.deepEqual(look(now, { pitch: -12.04 }), { yaw: -170, pitch: -12 });
  assert.deepEqual(look(now, {}), now);
  assert.deepEqual(now, { yaw: -170, pitch: 12.5 }); // not changed in place
});
