// Head tracking on its own: its WebSocket messages on a real server (random port) with a stand-in tracker,
// without the rest of the server. The whole server is tested from the outside in src/integration/.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { createLogger } from "../core/logger";
import { createWsHub } from "../core/ws-hub";
import { headtrackController } from "./headtrack.controller";
import { headtrackRoutes } from "./headtrack.routes";
import { HeadTracker } from "./headtrack.service";
import type { TrackerEvents } from "./tracker-process";

async function setup(t: test.TestContext) {
  const hub = createWsHub();
  const procs: Array<{ events: TrackerEvents; written: Buffer[] }> = [];
  const launch = (events: TrackerEvents) => {
    const p = { events, written: [] as Buffer[] };
    procs.push(p);
    return {
      write: (d: Buffer) => {
        p.written.push(d);
        return true;
      },
      kill: () => setImmediate(() => events.exit()),
    };
  };
  const headtrack = headtrackController(new HeadTracker(launch, hub.broadcast, createLogger("silent")), hub);
  headtrackRoutes(headtrack, hub);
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
    return { ws, send: (m: unknown) => ws.send(JSON.stringify(m)), next };
  };
  return { headtrack, procs, connect };
}

test("headtrack: on is told to every screen; the owner's frames reach the tracker, others' don't", async (t) => {
  const { headtrack, procs, connect } = await setup(t);
  const tv = await connect();
  const phone = await connect();
  tv.send({ type: "headtrack", on: true, extra: 1 });
  assert.deepEqual(await tv.next(), { type: "headtrack", on: true });
  assert.deepEqual(await phone.next(), { type: "headtrack", on: true });
  assert.deepEqual(headtrack.state(), { headtrack: true });
  phone.ws.send(Buffer.from("not mine"));
  phone.send({ type: "headtrack" }); // a reply after the frame: the server has handled the frame by then
  assert.equal(((await phone.next()) as { reason: string }).reason, "bad_command");
  tv.ws.send(Buffer.from("jpeg"));
  tv.send({ type: "headtrack", on: true }); // the same, for the owner's frame
  await tv.next();
  await phone.next();
  assert.deepEqual(
    procs[0].written.map((b) => b.subarray(4).toString()),
    ["jpeg"],
  );
  procs[0].events.line('{"x": 1, "y": 0, "z": 0}');
  assert.deepEqual(await phone.next(), { type: "head", x: 1, y: 0, z: 0 });
});

test("headtrack: the owner leaving stops the tracker and every screen hears it", async (t) => {
  const { headtrack, connect } = await setup(t);
  const tv = await connect();
  const phone = await connect();
  tv.send({ type: "headtrack", on: true });
  await phone.next();
  tv.ws.close();
  assert.deepEqual(await phone.next(), { type: "head", x: 0, y: 0, z: 0 });
  assert.deepEqual(await phone.next(), { type: "headtrack", on: false });
  assert.deepEqual(headtrack.state(), { headtrack: false });
});

test("headtrack: a bad headtrack message is answered bad_command, to the sender only", async (t) => {
  const { procs, connect } = await setup(t);
  const a = await connect();
  for (const bad of [{ type: "headtrack" }, { type: "headtrack", on: "yes" }, { type: "headtrack", on: 1 }]) {
    a.send(bad);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: bad });
  }
  assert.equal(procs.length, 0);
});
