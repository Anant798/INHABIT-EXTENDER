// Integration: the camera and the 2D / 3D view over the wire, and a new screen's state. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient } from "./client";

test("camera look-around: turns all the way round (wraps), tilt limited, either axis alone, sent to everyone, in a new client's state", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const a = await openClient(port);
  t.after(() => {
    a.ws.close();
    server.close();
  });
  await a.next();
  a.ws.send(JSON.stringify({ type: "camera", yaw: -400 }));
  assert.deepEqual(await a.next(), { type: "camera", yaw: -40, pitch: 0 }); // -400 = 40 left after a full turn
  a.ws.send(JSON.stringify({ type: "camera", yaw: 190 }));
  assert.deepEqual(await a.next(), { type: "camera", yaw: -170, pitch: 0 });
  a.ws.send(JSON.stringify({ type: "camera", pitch: 150 })); // past straight up: kept to the limit
  assert.deepEqual(await a.next(), { type: "camera", yaw: -170, pitch: 100 });
  a.ws.send(JSON.stringify({ type: "camera", pitch: -90 }));
  assert.deepEqual(await a.next(), { type: "camera", yaw: -170, pitch: -75 });
  a.ws.send(JSON.stringify({ type: "camera", yaw: 45.25, pitch: -12 }));
  assert.deepEqual(await a.next(), { type: "camera", yaw: 45.3, pitch: -12 });
  a.ws.send(JSON.stringify({ type: "camera", yaw: "left" }));
  assert.equal(((await a.next()) as { type: string }).type, "error");
  a.ws.send(JSON.stringify({ type: "camera", yaw: 10, pitch: "up" }));
  assert.equal(((await a.next()) as { type: string }).type, "error");
  const b = await openClient(port);
  t.after(() => b.ws.close());
  assert.deepEqual(await b.next(), {
    type: "state",
    state: {},
    camera: { yaw: 45.3, pitch: -12 },
    view: "3d",
    layout: {},
    room: null,
    headtrack: false,
    water: false,
    tap: false,
    angle: { pitch: 0, yaw: 0 },
    tile: { type: "tile", on: false, image: "/tile-image" },
  });
});

test("2D floor plan / 3D view: sent to every screen, kept for new ones, bad modes rejected", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const phone = await openClient(port);
  const tv = await openClient(port);
  t.after(() => {
    phone.ws.close();
    tv.ws.close();
    server.close();
  });
  assert.equal(((await tv.next()) as { view: string }).view, "3d");
  await phone.next();
  phone.ws.send(JSON.stringify({ type: "view", mode: "plan" }));
  assert.deepEqual(await tv.next(), { type: "view", mode: "plan" });
  assert.deepEqual(await phone.next(), { type: "view", mode: "plan" });
  phone.ws.send(JSON.stringify({ type: "view", mode: "sideways" }));
  assert.equal(((await phone.next()) as { reason: string }).reason, "bad_command");
  const late = await openClient(port);
  assert.equal(((await late.next()) as { view: string }).view, "plan");
  late.ws.close();
  // Switching views changes nothing in the design.
  assert.deepEqual(await (await fetch(`http://localhost:${port}/state`)).json(), {});
});
