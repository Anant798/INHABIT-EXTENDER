import test from "node:test";
import assert from "node:assert/strict";
import type { Layout } from "../generated/layout/layout";
import type { RoomSize } from "../generated/layout/room";
import { normaliseLayout, normaliseRoom } from "./normalise";

test("layout: offsets rounded to whole mm, a zero turn left out, extra fields dropped", () => {
  const sent = {
    commode: { dx: 300.4, dy: -50.6, r: 0, colour: "red" },
    "door-0": { dx: 100, dy: 0, r: 3 },
  } as unknown as Layout;
  assert.deepEqual(normaliseLayout(sent), { commode: { dx: 300, dy: -51 }, "door-0": { dx: 100, dy: 0, r: 3 } });
  assert.deepEqual(normaliseLayout({}), {});
});

test("room: sizes rounded to whole mm; a null door left out; null stays null", () => {
  assert.deepEqual(normaliseRoom({ w: 3300.6, d: 2600, h: 2700.2, door: { wall: "N", at: 1250.5 } }), {
    w: 3301,
    d: 2600,
    h: 2700,
    door: { wall: "N", at: 1251 },
  });
  assert.deepEqual(normaliseRoom({ w: 3300, d: 2600, h: 2700, door: null }), { w: 3300, d: 2600, h: 2700 });
  assert.deepEqual(normaliseRoom({ w: 3300, d: 2600, h: 2700, extra: 1 } as RoomSize), { w: 3300, d: 2600, h: 2700 });
  assert.equal(normaliseRoom(null), null);
});
