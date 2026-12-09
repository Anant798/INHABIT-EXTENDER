// The fixtures feature on its own: its WebSocket messages on a real server (random port), without the rest of the
// server. The whole server is tested from the outside in src/integration/fixtures.test.ts.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { createWsHub } from "../core/ws-hub";
import { fixturesController } from "./fixtures.controller";
import { fixturesRoutes } from "./fixtures.routes";
import { FixturesSession } from "./fixtures.service";

async function setup(t: test.TestContext) {
  const hub = createWsHub();
  const fixtures = fixturesController(new FixturesSession(), hub);
  fixturesRoutes(fixtures, hub);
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
    return { send: (m: unknown) => ws.send(JSON.stringify(m)), next };
  };
  return { fixtures, connect };
}

test("fixtures: the shower and the tap go on and off for every screen; extra fields ignored", async (t) => {
  const { fixtures, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  a.send({ type: "water", on: true, extra: 1 });
  assert.deepEqual(await a.next(), { type: "water", on: true });
  assert.deepEqual(await b.next(), { type: "water", on: true });
  b.send({ type: "tap", on: true });
  assert.deepEqual(await a.next(), { type: "tap", on: true });
  assert.deepEqual(fixtures.state(), { water: true, tap: true });
  a.send({ type: "water", on: false });
  assert.deepEqual(await b.next(), { type: "tap", on: true });
  assert.deepEqual(await b.next(), { type: "water", on: false });
  assert.deepEqual(fixtures.state(), { water: false, tap: true });
});

test("fixtures: a flush is passed on to every screen as it came, without extra fields, and changes nothing", async (t) => {
  const { fixtures, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  a.send({ type: "flush", hard: true });
  assert.deepEqual(await a.next(), { type: "flush" });
  assert.deepEqual(await b.next(), { type: "flush" });
  assert.deepEqual(fixtures.state(), { water: false, tap: false });
});

test("fixtures: a bad water or tap message is answered bad_command to the sender only, and changes nothing", async (t) => {
  const { fixtures, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  for (const bad of [
    { type: "water" },
    { type: "water", on: "yes" },
    { type: "water", on: 1 },
    { type: "tap", on: null },
    { type: "tap" },
  ]) {
    a.send(bad);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: bad });
  }
  b.send({ type: "flush" }); // b's first message is its own flush: it saw none of a's errors
  assert.deepEqual(await b.next(), { type: "flush" });
  assert.deepEqual(fixtures.state(), { water: false, tap: false });
});

test("fixtures: at the end of a session the shower and the tap go off, shower first", async (t) => {
  const { fixtures, connect } = await setup(t);
  const a = await connect();
  a.send({ type: "water", on: true });
  a.send({ type: "tap", on: true });
  await a.next();
  await a.next();
  fixtures.onSessionEnded();
  assert.deepEqual(await a.next(), { type: "water", on: false });
  assert.deepEqual(await a.next(), { type: "tap", on: false });
  assert.deepEqual(fixtures.state(), { water: false, tap: false });
});
