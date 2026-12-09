import test from "node:test";
import assert from "node:assert/strict";
import type { Layout } from "../generated/layout/layout";
import type { RoomSize } from "../generated/layout/room";
import { LayoutSession } from "./layout.service";
import type { PlanCode, PlanSource } from "./plan-files";

// A stand-in for plan.js + plan.json: one commode, moved by the layout; the plan remembers the room it was resized to.
type FakePlan = { size: RoomSize | null };
const code: PlanCode = {
  moves3d: (plan, choices, layout) => [
    {
      objects: [`SM_Commode_${(choices as { commode?: string }).commode ?? "A"}`],
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      tx: (layout.commode?.dx ?? 0) + ((plan as FakePlan).size ? 1000 : 0),
      ty: 0,
    },
  ],
  resize: (_plan, size) => ({ size }),
  doorLayout: (_plan, door) => ({ dx: door.at - 1520, dy: 0 }), // the door's middle was 1520 mm along
};
const plan: PlanSource = () => ({ code, plan: { size: null } });
const resizing: PlanSource = (room) => ({ code, plan: room ? code.resize({}, room) : { size: null } });

function session(source: PlanSource = resizing) {
  const warnings: string[] = [];
  const s = new LayoutSession(source, { warn: (_o: unknown, msg?: string) => void warnings.push(msg ?? "") } as never);
  return { s, warnings };
}

test("layout session: starts with nothing moved and no moves needed; a layout is kept rounded", () => {
  const { s } = session();
  assert.deepEqual([s.layout(), s.room(), s.anyMoves()], [{}, null, false]);
  assert.deepEqual(s.setLayout({ commode: { dx: 300.4, dy: 0, r: 0 } } as Layout), { commode: { dx: 300, dy: 0 } });
  assert.deepEqual(s.layout(), { commode: { dx: 300, dy: 0 } });
  assert.equal(s.anyMoves(), true);
});

test("layout session: a new room replaces the layout with the door's move, or with nothing", () => {
  const { s } = session();
  s.setLayout({ commode: { dx: 300, dy: 0 } });
  const withDoor = s.setRoom({ w: 3300, d: 2600, h: 2700.4, door: { wall: "S", at: 1100 } });
  assert.deepEqual(withDoor, {
    room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } },
    layout: { "door-0": { dx: -420, dy: 0 } },
  });
  assert.deepEqual(s.setRoom({ w: 3300, d: 2600, h: 2700 }).layout, {});
  assert.equal(s.anyMoves(), true); // a resized room alone needs moves
  assert.deepEqual(s.setRoom(null), { room: null, layout: {} });
  assert.equal(s.anyMoves(), false);
});

test("layout session: moves for the chosen models, the layout and the resized room", () => {
  const { s } = session();
  s.setLayout({ commode: { dx: 300, dy: 0 } });
  assert.deepEqual(
    s.moves({ commode: "B" }).map((m) => [m.objects[0], m.x]),
    [["SM_Commode_B", 30]],
  );
  s.setRoom({ w: 3300, d: 2600, h: 2700 });
  assert.deepEqual(
    s.moves({}).map((m) => [m.objects[0], m.x]),
    [["SM_Commode_A", 100]],
  ); // the layout went; the room moved it
});

test("layout session: when the plan can't be read, no moves and a warning, never a throw", () => {
  const { s, warnings } = session(() => {
    throw new Error("no plan.json");
  });
  assert.deepEqual(s.moves({}), []);
  assert.deepEqual(warnings, ["Can't work out the 3D moves"]);
  const none = session(() => ({ code: null, plan: {} })).s; // plan.js defines no plan code
  assert.deepEqual(none.moves({}), []);
});

test("layout session: reset clears the layout and the room", () => {
  const { s } = session(plan);
  s.setRoom({ w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } });
  s.reset();
  assert.deepEqual([s.layout(), s.room(), s.anyMoves()], [{}, null, false]);
});
