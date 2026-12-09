// The view feature on its own: its WebSocket messages on a real server (random port), without the rest of the
// server. The whole server is tested from the outside in src/integration/.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { createWsHub } from "../core/ws-hub";
import { viewController } from "./view.controller";
import { viewRoutes } from "./view.routes";
import { ViewSession } from "./view.service";

async function setup(t: test.TestContext) {
  const hub = createWsHub();
  const view = viewController(new ViewSession(), hub);
  viewRoutes(view, hub);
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
  return { view, connect };
}

test("view: a camera message turns the camera for every screen; either angle alone; extra fields ignored", async (t) => {
  const { view, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  a.send({ type: "camera", yaw: 190, extra: true });
  assert.deepEqual(await a.next(), { type: "camera", yaw: -170, pitch: 0 });
  assert.deepEqual(await b.next(), { type: "camera", yaw: -170, pitch: 0 });
  a.send({ type: "camera", pitch: 150 });
  assert.deepEqual(await b.next(), { type: "camera", yaw: -170, pitch: 100 });
  assert.deepEqual(view.state(), { camera: { yaw: -170, pitch: 100 }, view: "3d" });
});

test("view: a bad camera message is answered bad_command to the sender only, and changes nothing", async (t) => {
  const { view, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  for (const bad of [
    { type: "camera" }, // neither angle
    { type: "camera", yaw: "left" },
    { type: "camera", yaw: 10, pitch: "up" }, // one good angle doesn't save a bad one
    { type: "camera", yaw: null },
  ]) {
    a.send(bad);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: bad });
  }
  b.send({ type: "view", mode: "plan" }); // b's first message is the reply to its own: it saw none of a's
  assert.deepEqual(await b.next(), { type: "view", mode: "plan" });
  assert.deepEqual(view.state().camera, { yaw: 0, pitch: 0 });
});

test("view: the view mode goes to every screen; other modes are refused", async (t) => {
  const { view, connect } = await setup(t);
  const a = await connect();
  a.send({ type: "view", mode: "sideways" });
  assert.deepEqual(await a.next(), {
    type: "error",
    reason: "bad_command",
    received: { type: "view", mode: "sideways" },
  });
  a.send({ type: "view", mode: "plan" });
  assert.deepEqual(await a.next(), { type: "view", mode: "plan" });
  assert.equal(view.state().view, "plan");
});

test("view: at the end of a session the camera and the view go back, camera first", async (t) => {
  const { view, connect } = await setup(t);
  const a = await connect();
  a.send({ type: "camera", yaw: 40, pitch: 10 });
  a.send({ type: "view", mode: "plan" });
  await a.next();
  await a.next();
  view.onSessionEnded();
  assert.deepEqual(await a.next(), { type: "camera", yaw: 0, pitch: 0 });
  assert.deepEqual(await a.next(), { type: "view", mode: "3d" });
  assert.deepEqual(view.state(), { camera: { yaw: 0, pitch: 0 }, view: "3d" });
});
