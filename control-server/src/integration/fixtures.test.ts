// Integration: the shower, the basin tap and the flush over the wire, and a new screen's state. The whole server, on
// a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient } from "./client";

test("the shower, the tap and the head's angle: sent to every screen, a flush passed on, kept for new ones, bad values rejected, off and straight after end-session", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const a = await openClient(port);
  await a.next();
  a.ws.send(JSON.stringify({ type: "water", on: true }));
  assert.deepEqual(await a.next(), { type: "water", on: true });
  a.ws.send(JSON.stringify({ type: "water", on: "yes" }));
  assert.equal(((await a.next()) as { type: string }).type, "error");
  a.ws.send(JSON.stringify({ type: "tap", on: true }));
  assert.deepEqual(await a.next(), { type: "tap", on: true });
  a.ws.send(JSON.stringify({ type: "flush" }));
  assert.deepEqual(await a.next(), { type: "flush" });
  a.ws.send(JSON.stringify({ type: "angle", pitch: 45 }));
  assert.deepEqual(await a.next(), { type: "angle", pitch: 30, yaw: 0 });
  a.ws.send(JSON.stringify({ type: "angle", yaw: "left" }));
  assert.equal(((await a.next()) as { type: string }).type, "error");
  const b = await openClient(port);
  const first = (await b.next()) as { water: boolean; tap: boolean; angle: unknown };
  assert.equal(first.water, true);
  assert.equal(first.tap, true);
  assert.deepEqual(first.angle, { pitch: 30, yaw: 0 });
  a.ws.send(JSON.stringify({ type: "end-session" }));
  const ended: Array<{ type: string; on?: boolean; pitch?: number; yaw?: number }> = [];
  for (;;) {
    const m = (await b.next()) as { type: string; on?: boolean; pitch?: number; yaw?: number };
    ended.push(m);
    if (m.type === "session-ended") break;
  }
  assert.deepEqual(
    ended.filter((m) => m.type === "angle" || m.type === "water" || m.type === "tap"),
    [
      { type: "angle", pitch: 0, yaw: 0 },
      { type: "water", on: false },
      { type: "tap", on: false },
    ],
  );
  // Off before the camera and the view are put back, as headtrack is.
  assert.ok(ended.findIndex((m) => m.type === "tap") < ended.findIndex((m) => m.type === "camera"));
  a.ws.close();
  b.ws.close();
  server.close();
});

test("the shower is not a design choice: undo leaves it running", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const a = await openClient(port);
  t.after(() => {
    a.ws.close();
    server.close();
  });
  await a.next();
  a.ws.send(JSON.stringify({ type: "set", category: "showerhead", value: "C" }));
  assert.deepEqual(await a.next(), { type: "set", category: "showerhead", value: "C" });
  a.ws.send(JSON.stringify({ type: "water", on: true }));
  assert.deepEqual(await a.next(), { type: "water", on: true });
  a.ws.send(JSON.stringify({ type: "undo" }));
  assert.deepEqual(await a.next(), { type: "set", category: "showerhead", value: "A" });
  const b = await openClient(port);
  t.after(() => b.ws.close());
  assert.equal(((await b.next()) as { water: boolean }).water, true);
});
