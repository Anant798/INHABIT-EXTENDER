// The room feature on its own: its router and WebSocket messages on a real server (random port), without
// the rest of the server. The whole server is tested from the outside in src/integration/.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import WebSocket from "ws";
import { CATEGORIES, OPTIONS, optionName } from "../catalogue";
import { createEventBus } from "../core/events";
import { createWsHub } from "../core/ws-hub";
import type { RoomEvents } from "./room.events";
import { roomController } from "./room.controller";
import { roomRouter } from "./room.routes";
import { RoomSession } from "./room.service";

async function setup(t: test.TestContext) {
  const hub = createWsHub();
  const events = createEventBus<RoomEvents>();
  const seen: string[] = []; // the events, as "name categories"
  events.on("changed", ({ categories }) => seen.push(`changed ${categories.join(",")}`));
  // A listener that tells the screens something, as headtrack/ does: it must arrive before session-ended.
  events.on("session-ended", () => {
    seen.push("session-ended");
    hub.broadcast({ type: "listener" });
  });
  const room = roomController(new RoomSession({ options: OPTIONS, name: optionName }), hub, events);
  const app = express();
  app.use(roomRouter(room, hub));
  app.use((_req, res) => void res.writeHead(404).end());
  const server = http.createServer(app);
  hub.attach(server);
  server.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `localhost:${(server.address() as AddressInfo).port}`;
  const clients: WebSocket[] = [];
  t.after(() => {
    for (const c of clients) c.close();
    server.close();
  });
  const connect = async () => {
    const ws = new WebSocket(`ws://${base}`);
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
    return { send: (m: unknown) => ws.send(JSON.stringify(m)), next };
  };
  const state = async () => (await fetch(`http://${base}/state`)).json();
  return { base, room, seen, connect, state };
}

test("room: a set reaches every screen, shows in GET /state, and emits changed", async (t) => {
  const { connect, state, seen } = await setup(t);
  const a = await connect();
  const b = await connect();
  a.send({ type: "set", category: "tap", value: "B", extra: "ignored" });
  assert.deepEqual(await a.next(), { type: "set", category: "tap", value: "B" });
  assert.deepEqual(await b.next(), { type: "set", category: "tap", value: "B" });
  assert.deepEqual(await state(), { tap: "B" });
  assert.deepEqual(seen, ["changed tap"]);
});

test("room: GET /state is plain JSON; GET only, exact path", async (t) => {
  const { base } = await setup(t);
  const r = await fetch(`http://${base}/state`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.equal(await r.text(), "{}");
  for (const [method, url] of [
    ["HEAD", "/state"],
    ["POST", "/state"],
    ["GET", "/state/"],
    ["GET", "/State"],
  ]) {
    assert.equal((await fetch(`http://${base}${url}`, { method })).status, 404, `${method} ${url}`);
  }
});

test("room: a bad set is answered bad_command to the sender only, and changes nothing", async (t) => {
  const { connect, state, seen } = await setup(t);
  const a = await connect();
  const b = await connect();
  for (const bad of [
    { type: "set", category: "bathtub", value: "X" }, // not an item (schema)
    { type: "set", category: "tap" }, // no value (schema)
    { type: "set", category: "tap", value: 2 }, // not a string (schema)
    { type: "set", category: "tap", value: "Z" }, // not one of the tap's options (code)
  ]) {
    a.send(bad);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: bad });
  }
  b.send({ type: "undo" }); // b's first message is its own reply: it saw none of a's
  assert.deepEqual(await b.next(), { type: "error", reason: "nothing_to_undo" });
  assert.deepEqual(await state(), {});
  assert.deepEqual(seen, []);
});

test("room: a pairing change goes to everyone with a caption; one undo reverts both", async (t) => {
  const { connect, state, seen } = await setup(t);
  const a = await connect();
  a.send({ type: "set", category: "washbasin", value: "C" });
  assert.deepEqual(await a.next(), { type: "set", category: "washbasin", value: "C" });
  assert.deepEqual(await a.next(), { type: "set", category: "tap", value: "B" });
  const caption = (await a.next()) as { type: string; transcript: string; reply: string };
  assert.equal(caption.type, "voice");
  assert.equal(caption.transcript, "");
  assert.match(caption.reply, /^The Vox basin needs a wall-mounted tap/);
  a.send({ type: "undo" });
  assert.deepEqual(await a.next(), { type: "set", category: "washbasin", value: OPTIONS.washbasin[0] });
  assert.deepEqual(await a.next(), { type: "set", category: "tap", value: OPTIONS.tap[0] });
  assert.deepEqual(await state(), {});
  assert.deepEqual(seen, ["changed washbasin,tap", "changed washbasin,tap"]);
});

test("room: end-session sets every item to its first option, lets listeners speak, then sends session-ended", async (t) => {
  const { connect, state, seen } = await setup(t);
  const a = await connect();
  a.send({ type: "set", category: "tapfinish", value: "Brass" });
  await a.next();
  a.send({ type: "end-session" });
  for (const c of CATEGORIES) assert.deepEqual(await a.next(), { type: "set", category: c, value: OPTIONS[c][0] });
  assert.deepEqual(await a.next(), { type: "listener" });
  assert.deepEqual(await a.next(), { type: "session-ended" });
  assert.deepEqual(await state(), {});
  assert.deepEqual(seen, ["changed tapfinish", "session-ended"]);
  a.send({ type: "undo" });
  assert.deepEqual(await a.next(), { type: "error", reason: "nothing_to_undo" });
});

test("room: the commands other features use tell every screen too (voice)", async (t) => {
  const { connect, room } = await setup(t);
  const a = await connect();
  assert.equal(room.set({ category: "lighting", value: "Warm" }), null);
  assert.deepEqual(await a.next(), { type: "set", category: "lighting", value: "Warm" });
  assert.deepEqual(room.choices(), { lighting: "Warm" });
  assert.deepEqual(room.undo(), { category: "lighting", previous: undefined });
  assert.deepEqual(await a.next(), { type: "set", category: "lighting", value: OPTIONS.lighting[0] });
  assert.equal(room.undo(), null);
});
