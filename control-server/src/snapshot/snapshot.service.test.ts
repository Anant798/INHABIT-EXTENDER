import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "../core/validate";
import { SnapshotService, type SnapshotSources } from "./snapshot.service";

const sources = (layout: ReturnType<SnapshotSources["layout"]>): SnapshotSources => ({
  choices: () => ({ tap: "B" }),
  view: () => ({ camera: { yaw: 45.3, pitch: -12 }, view: "plan" }),
  layout: () => layout,
  headtrack: () => ({ headtrack: true }),
  fixtures: () => ({ water: true, tap: false, angle: { pitch: 10, yaw: -5.5 } }),
  tile: () => ({ tile: { type: "tile", on: false, image: "/tile-image" } }),
});

test("snapshot: every feature's part in one message, keys in the order they always had, matching the schema", () => {
  const msg = new SnapshotService(sources({ layout: {}, room: null })).current();
  assert.equal(
    JSON.stringify(msg),
    '{"type":"state","state":{"tap":"B"},"camera":{"yaw":45.3,"pitch":-12},"view":"plan","layout":{},"room":null,"headtrack":true,"water":true,"tap":false,"angle":{"pitch":10,"yaw":-5.5},"tile":{"type":"tile","on":false,"image":"/tile-image"}}',
  );
  validate("snapshot/state.schema.json", msg, "the state message");
});

test("snapshot: moves last, and only when the layout gives them", () => {
  const moves = [{ objects: ["SM_Commode_A"], x: 30, y: 5, yaw: 0, sx: 1, sy: 1 }];
  const room = { w: 3300, d: 2600, h: 2700, door: { wall: "S" as const, at: 1100 } };
  const msg = new SnapshotService(sources({ layout: { commode: { dx: 300, dy: -50 } }, room, moves })).current();
  assert.deepEqual(Object.keys(msg), [
    "type",
    "state",
    "camera",
    "view",
    "layout",
    "room",
    "headtrack",
    "water",
    "tap",
    "angle",
    "tile",
    "moves",
  ]);
  assert.deepEqual(msg.moves, moves);
  validate("snapshot/state.schema.json", msg, "the state message");
});

test("snapshot: the schema refuses what no screen expects (unknown items, a half camera, extra fields)", () => {
  const ok = new SnapshotService(sources({ layout: {}, room: null })).current();
  for (const bad of [
    { ...ok, state: { bathtub: "X" } },
    { ...ok, camera: { yaw: 1 } },
    { ...ok, extra: 1 },
    { ...ok, view: "2d" },
    { ...ok, water: "on" },
    { ...ok, angle: { pitch: 1 } },
    { ...ok, tile: { type: "tile", on: true, w: 5 } },
  ]) {
    assert.throws(() => validate("snapshot/state.schema.json", bad, "the state message"), /doesn't match its schema/);
  }
});

test("snapshot: each call reads the parts again", () => {
  let tap = "A";
  const service = new SnapshotService({ ...sources({ layout: {}, room: null }), choices: () => ({ tap }) });
  assert.deepEqual(service.current().state, { tap: "A" });
  tap = "C";
  assert.deepEqual(service.current().state, { tap: "C" });
});
