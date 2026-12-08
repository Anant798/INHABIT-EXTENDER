import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { createWsHub, type WsHub } from "./ws-hub";
import { MessageRefused } from "./errors";
import type { WsError } from "../generated/common/ws-error";

// A hub on a real HTTP server (random port), with a client that queues every message it gets.
async function setup(t: test.TestContext, wire: (hub: WsHub) => void = () => {}) {
  const hub = createWsHub();
  wire(hub);
  const server = http.createServer((_req, res) => res.writeHead(404).end());
  hub.attach(server);
  server.listen(0);
  await new Promise((r) => server.once("listening", r));
  const port = (server.address() as AddressInfo).port;
  const clients: WebSocket[] = [];
  t.after(() => { for (const c of clients) c.close(); server.close(); });
  const connect = async () => {
    const ws = new WebSocket(`ws://localhost:${port}`);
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
    return { ws, next };
  };
  return { hub, port, connect };
}

test("ws-hub: a registered type goes to its handler; broadcast reaches every client", async (t) => {
  const { connect } = await setup(t, (hub) => {
    hub.on("ping", (_ws, msg) => hub.broadcast({ type: "pong", n: msg.n }));
  });
  const a = await connect();
  const b = await connect();
  a.ws.send(JSON.stringify({ type: "ping", n: 3 }));
  assert.deepEqual(await a.next(), { type: "pong", n: 3 });
  assert.deepEqual(await b.next(), { type: "pong", n: 3 });
});

test("ws-hub: bad JSON answers bad_json to the sender only", async (t) => {
  const { connect } = await setup(t, (hub) => hub.on("ping", () => hub.broadcast({ type: "pong" })));
  const a = await connect();
  const b = await connect();
  a.ws.send("{nope");
  assert.deepEqual(await a.next(), { type: "error", reason: "bad_json" });
  b.ws.send(JSON.stringify({ type: "ping" })); // b's next message is the pong, not a's error
  assert.deepEqual(await b.next(), { type: "pong" });
});

test("ws-hub: unregistered messages go to the fallback; without one, bad_command with what was received", async (t) => {
  const seen: unknown[] = [];
  const withFallback = await setup(t, (hub) => hub.fallback((ws, msg) => { seen.push(msg); hub.send(ws, { type: "ok" }); }));
  const a = await withFallback.connect();
  a.ws.send(JSON.stringify({ type: "set", x: 1 }));
  assert.deepEqual(await a.next(), { type: "ok" });
  a.ws.send("42"); // valid JSON, not an object
  assert.deepEqual(await a.next(), { type: "ok" });
  assert.deepEqual(seen, [{ type: "set", x: 1 }, 42]);

  const bare = await setup(t);
  const b = await bare.connect();
  b.ws.send(JSON.stringify({ type: "nope" }));
  assert.deepEqual(await b.next(), { type: "error", reason: "bad_command", received: { type: "nope" } });
});

test("ws-hub: connection hooks run first, in order; close and binary hooks get the connection", async (t) => {
  const events: string[] = [];
  let closed: () => void = () => {};
  const done = new Promise<void>((r) => (closed = r));
  const { connect } = await setup(t, (hub) => {
    hub.onConnection((ws) => hub.send(ws, { type: "first" }));
    hub.onConnection((ws) => hub.send(ws, { type: "second" }));
    hub.onBinary((ws, data) => { events.push(`binary ${data.length}`); hub.send(ws, { type: "got" }); });
    hub.onClose(() => { events.push("close"); closed(); });
  });
  const a = await connect();
  assert.deepEqual(await a.next(), { type: "first" });
  assert.deepEqual(await a.next(), { type: "second" });
  a.ws.send(Buffer.from([1, 2, 3]), { binary: true });
  assert.deepEqual(await a.next(), { type: "got" });
  a.ws.close();
  await done;
  assert.deepEqual(events, ["binary 3", "close"]);
});

test("ws-hub: one handler per type", () => {
  const hub = createWsHub();
  hub.on("set", () => {});
  assert.throws(() => hub.on("set", () => {}), /already has a handler/);
});

// Any schema in schema/ will do: the WebSocket error reply is one, with "type" fixed to "error".
const SAMPLE_SCHEMA = "common/ws-error.schema.json";

test("ws-hub: with a schema, only matching messages reach the handler; the rest are answered bad_command", async (t) => {
  const seen: unknown[] = [];
  const { connect } = await setup(t, (hub) =>
    hub.on<WsError>("error", (ws, msg) => { seen.push(msg); hub.send(ws, { type: "ok", reason: msg.reason }); }, SAMPLE_SCHEMA));
  const a = await connect();
  a.ws.send(JSON.stringify({ type: "error", reason: "nope", extra: 1 }));
  assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: { type: "error", reason: "nope", extra: 1 } });
  a.ws.send(JSON.stringify({ type: "error", reason: "bad_json" }));
  assert.deepEqual(await a.next(), { type: "ok", reason: "bad_json" });
  assert.deepEqual(seen, [{ type: "error", reason: "bad_json" }]);
});

test("ws-hub: a schema id that doesn't exist fails when registering, not on the first message", () => {
  assert.throws(() => createWsHub().on("x", () => {}, "nope/nope.schema.json"), /No schema "nope\/nope\.schema\.json"/);
});

test("ws-hub: a handler refuses with MessageRefused: the sender gets the reason (bad_command echoes the message)", async (t) => {
  const { connect } = await setup(t, (hub) => {
    hub.on("undo", () => { throw new MessageRefused("nothing_to_undo"); });
    hub.on("set", () => { throw new MessageRefused("bad_command"); });
  });
  const a = await connect();
  const b = await connect();
  a.ws.send(JSON.stringify({ type: "undo" }));
  assert.deepEqual(await a.next(), { type: "error", reason: "nothing_to_undo" });
  a.ws.send(JSON.stringify({ type: "set", value: "Z" }));
  assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: { type: "set", value: "Z" } });
  b.ws.send(JSON.stringify({ type: "undo" })); // b got nothing of a's: its first message is its own error
  assert.deepEqual(await b.next(), { type: "error", reason: "nothing_to_undo" });
});

test("ws-hub: upgrades under a registered path go to its handler, not the hub", async (t) => {
  const paths: string[] = [];
  const { port } = await setup(t, (hub) => hub.upgrade("/stream-ws", (req, socket) => { paths.push(req.url || ""); socket.destroy(); }));
  const ws = new WebSocket(`ws://localhost:${port}/stream-ws?x=1`);
  await new Promise((r) => ws.once("error", r)); // the handler closed it: no WebSocket here
  assert.deepEqual(paths, ["/stream-ws?x=1"]);
});
