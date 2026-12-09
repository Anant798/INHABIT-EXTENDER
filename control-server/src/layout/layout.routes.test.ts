// The layout feature on its own: its WebSocket messages on a real server (random port), with a stand-in for the
// plan files and the room's choices, without the rest of the server. The whole server (with the real plan) is tested
// from the outside in src/integration/.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { createWsHub } from "../core/ws-hub";
import type { Choices } from "../room";
import { layoutController } from "./layout.controller";
import { layoutRoutes } from "./layout.routes";
import { LayoutSession } from "./layout.service";
import type { PlanCode } from "./plan-files";

// One commode, moved by the layout.
const code: PlanCode = {
  moves3d: (_plan, choices, layout) => [
    {
      objects: [`SM_Commode_${(choices as Choices).commode ?? "A"}`],
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      tx: layout.commode?.dx ?? 0,
      ty: 0,
    },
  ],
  resize: (plan) => plan,
  doorLayout: (_plan, door) => ({ dx: door.at - 1520, dy: 0 }),
};

async function setup(t: test.TestContext) {
  const hub = createWsHub();
  const choices: Choices = {};
  const quiet = { warn: () => {} } as never;
  const layout = layoutController(
    new LayoutSession(() => ({ code, plan: {} }), quiet),
    { choices: () => ({ ...choices }) },
    hub,
  );
  layoutRoutes(layout, hub);
  const server = http.createServer((_req, res) => void res.writeHead(404).end());
  hub.attach(server);
  server.listen(0);
  await new Promise((r) => server.once("listening", r));
  const url = `ws://localhost:${(server.address() as AddressInfo).port}`;
  const clients: WebSocket[] = [];
  t.after(() => {
    for (const c of clients) c.close();
    server.close();
  });
  const connect = async () => {
    const ws = new WebSocket(url);
    clients.push(ws);
    const queue: unknown[] = [];
    const waiters: Array<(m: unknown) => void> = [];
    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      if (waiters.length) waiters.shift()!(m);
      else queue.push(m);
    });
    await new Promise((r) => ws.once("open", r));
    const next = () => (queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => waiters.push(r)));
    return { send: (m: unknown) => ws.send(JSON.stringify(m)), next, pending: () => queue.length };
  };
  return { layout, choices, connect };
}

const moves = (objects: string, x: number) => ({
  type: "moves",
  moves: [{ objects: [objects], x, y: 0, yaw: 0, sx: 1, sy: 1 }],
});
// As sent: JSON turns an unturned object's -0 yaw into 0.
const asSent = (m: unknown) => JSON.parse(JSON.stringify(m));

test("layout: a layout goes to every screen, rounded, then the 3D moves", async (t) => {
  const { layout, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  a.send({ type: "layout", layout: { commode: { dx: 300.4, dy: -50, extra: 1 }, "door-0": { dx: 100, dy: 0, r: 3 } } });
  for (const c of [a, b]) {
    assert.deepEqual(await c.next(), {
      type: "layout",
      layout: { commode: { dx: 300, dy: -50 }, "door-0": { dx: 100, dy: 0, r: 3 } },
    });
    assert.deepEqual(await c.next(), moves("SM_Commode_A", 30));
  }
  assert.deepEqual(asSent(layout.state()), {
    layout: { commode: { dx: 300, dy: -50 }, "door-0": { dx: 100, dy: 0, r: 3 } },
    room: null,
    moves: moves("SM_Commode_A", 30).moves,
  });
});

test("layout: bad layouts and rooms are answered bad_command to the sender only, and change nothing", async (t) => {
  const { layout, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const tooMany = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, { dx: 0, dy: 0 }]));
  for (const bad of [
    { type: "layout" }, // no layout
    { type: "layout", layout: [1] },
    { type: "layout", layout: { "../x": { dx: 1, dy: 1 } } },
    { type: "layout", layout: { ["k".repeat(33)]: { dx: 1, dy: 1 } } },
    { type: "layout", layout: { commode: { dx: "1", dy: 0 } } },
    { type: "layout", layout: { commode: { dx: 1 } } },
    { type: "layout", layout: { commode: { dx: 1e9, dy: 0 } } },
    { type: "layout", layout: { commode: { dx: 0, dy: 0, r: 5 } } },
    { type: "layout", layout: { commode: null } },
    { type: "layout", layout: tooMany },
    { type: "room" }, // no room
    { type: "room", room: { w: 900, d: 2400, h: 2700 } }, // too small
    { type: "room", room: { w: 3300, d: 2600 } },
    { type: "room", room: [3300, 2600, 2700] },
    { type: "room", room: { w: 3300, d: 2600, h: 2700, door: { wall: "X", at: 100 } } },
    { type: "room", room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 7000 } } },
    { type: "room", room: { w: 3300, d: 2600, h: 2700, door: 5 } },
  ]) {
    a.send(bad);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: bad }, JSON.stringify(bad));
  }
  a.send({ type: "layout", layout: { ["K".repeat(32)]: { dx: 0, dy: 0 } } }); // the longest key, any case: fine
  assert.equal(((await a.next()) as { type: string }).type, "layout");
  assert.equal(((await b.next()) as { type: string }).type, "layout"); // b's first message: it saw none of the errors
  assert.equal(layout.state().room, null);
});

test("layout: a room goes to every screen with the door's layout and the moves; null goes back to the room as built", async (t) => {
  const { layout, connect } = await setup(t);
  const a = await connect();
  a.send({ type: "layout", layout: { commode: { dx: 300, dy: 0 } } });
  await a.next();
  await a.next();
  a.send({ type: "room", room: { w: 3300.4, d: 2600, h: 2700, door: { wall: "S", at: 1100 } } });
  assert.deepEqual(await a.next(), {
    type: "room",
    room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } },
  });
  assert.deepEqual(await a.next(), { type: "layout", layout: { "door-0": { dx: -420, dy: 0 } } }); // the commode's move went
  assert.deepEqual(await a.next(), moves("SM_Commode_A", 0));
  a.send({ type: "room", room: null });
  assert.deepEqual(await a.next(), { type: "room", room: null });
  assert.deepEqual(await a.next(), { type: "layout", layout: {} });
  assert.deepEqual(await a.next(), moves("SM_Commode_A", 0));
  assert.deepEqual(layout.state(), { layout: {}, room: null }); // nothing moved: no moves in a new screen's state
});

test("layout: a new model of a moved item is placed again; nothing is sent when nothing is moved or the item doesn't move", async (t) => {
  const { layout, choices, connect } = await setup(t);
  const a = await connect();
  layout.onChanged({ categories: ["commode"] }); // nothing moved yet
  a.send({ type: "layout", layout: { commode: { dx: 300, dy: 0 } } });
  await a.next();
  assert.deepEqual(await a.next(), moves("SM_Commode_A", 30)); // the first message after the layout's: nothing came from onChanged
  layout.onChanged({ categories: ["lighting", "walltile"] }); // not a moving item
  choices.commode = "B";
  layout.onChanged({ categories: ["commode"] });
  assert.deepEqual(await a.next(), moves("SM_Commode_B", 30));
  assert.equal(a.pending(), 0);
});

test("layout: at the end of a session the layout and the room are cleared and every screen told: layout, room, moves", async (t) => {
  const { layout, connect } = await setup(t);
  const a = await connect();
  a.send({ type: "room", room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } } });
  for (let i = 0; i < 3; i++) await a.next();
  layout.onSessionEnded();
  assert.deepEqual(await a.next(), { type: "layout", layout: {} });
  assert.deepEqual(await a.next(), { type: "room", room: null });
  assert.deepEqual(await a.next(), moves("SM_Commode_A", 0));
  assert.deepEqual(layout.state(), { layout: {}, room: null });
});
