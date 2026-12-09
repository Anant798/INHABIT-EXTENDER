import test from "node:test";
import assert from "node:assert/strict";
import { MOVING, toUnrealMove, type PlanMove } from "./moves";

const still: PlanMove = { objects: ["SM_Commode_A"], a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
// As sent (JSON): an unturned object's yaw is -0 in JavaScript, 0 on the wire.
const unreal = (m: PlanMove) => JSON.parse(JSON.stringify(toUnrealMove(m)));

test("moves: plan mm become Unreal cm with y flipped; names use _ for .", () => {
  assert.deepEqual(unreal({ ...still, objects: ["SM_TowelBar_Post_0.18"], tx: 300, ty: -50 }), {
    objects: ["SM_TowelBar_Post_0_18"],
    x: 30,
    y: 5,
    yaw: 0,
    sx: 1,
    sy: 1,
  });
  assert.deepEqual(unreal({ ...still, tx: 12.345, ty: 0 }).x, 1.23); // to 0.01 cm
});

test("moves: a quarter turn clockwise on the plan is yaw +90; a stretch is kept; a mirror stretches negative", () => {
  const turned = unreal({ ...still, a: 0, b: 1, c: -1, d: 0 });
  assert.equal(turned.yaw, 90);
  assert.deepEqual([turned.sx, turned.sy], [1, 1]);
  const wider = unreal({ ...still, a: 1.23456, d: 0.5 });
  assert.deepEqual([wider.sx, wider.sy], [1.235, 0.5]);
  const mirrored = unreal({ ...still, d: -1 }); // a door hinged on its other side
  assert.deepEqual([mirrored.yaw, mirrored.sx, mirrored.sy], [0, 1, -1]);
});

test("moves: wall blocks also get a height and a height stretch (1 when not given)", () => {
  assert.deepEqual(unreal({ ...still, tz: 300, sz: 0.5 }), { ...unreal(still), z: 30, sz: 0.5 });
  assert.deepEqual(unreal({ ...still, tz: 0 }), { ...unreal(still), z: 0, sz: 1 });
  assert.ok(!("z" in toUnrealMove(still)));
});

test("moves: the models that stand where the plan moved them", () => {
  assert.deepEqual([...MOVING], ["tap", "commode", "washbasin", "showerhead"]);
});
