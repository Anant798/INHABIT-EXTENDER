// Integration: the room over the wire: set, undo, the pairing rule (also through voice) and end-session. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient, say } from "./client";

test("a command from one client reaches another, and GET /state reflects it", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;

  const tablet = await openClient(port);
  await tablet.next();
  const unreal = await openClient(port);
  await unreal.next();

  tablet.ws.send(JSON.stringify({ type: "set", category: "tap", value: "B" }));
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "B" });

  const state = (await (await fetch(`http://localhost:${port}/state`)).json()) as Record<string, string>;
  assert.equal(state.tap, "B");

  tablet.ws.close();
  unreal.ws.close();
  server.close();
});

test("undo reverts the last change and tells every client", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;

  const a = await openClient(port);
  await a.next();
  const b = await openClient(port);
  await b.next();

  a.ws.send(JSON.stringify({ type: "set", category: "lighting", value: "Warm" }));
  await b.next();
  a.ws.send(JSON.stringify({ type: "set", category: "lighting", value: "Daylight" }));
  await b.next();

  a.ws.send(JSON.stringify({ type: "undo" }));
  assert.deepEqual(await b.next(), { type: "set", category: "lighting", value: "Warm" });

  const state = (await (await fetch(`http://localhost:${port}/state`)).json()) as Record<string, string>;
  assert.equal(state.lighting, "Warm");

  a.ws.close();
  b.ws.close();
  server.close();
});

test("undo with nothing to undo replies with an error, not a crash", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;

  const a = await openClient(port);
  await a.next();

  a.ws.send(JSON.stringify({ type: "undo" }));
  const reply = await a.next();
  assert.equal((reply as { type: string }).type, "error");

  a.ws.close();
  server.close();
});

test("an unknown category is rejected, not broadcast", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;

  const a = await openClient(port);
  await a.next();
  const b = await openClient(port);
  await b.next();

  a.ws.send(JSON.stringify({ type: "set", category: "bathtub", value: "X" }));
  const reply = await a.next();
  assert.equal((reply as { type: string }).type, "error");

  a.ws.close();
  b.ws.close();
  server.close();
});

test("Vox basin with the Vive deck tap: the Vive wall tap follows, says why, and one undo reverts both", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const unreal = await openClient(port);
  t.after(() => {
    unreal.ws.close();
    server.close();
  });
  await unreal.next();

  await say(port, "the vive tap");
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "C" });
  await unreal.next(); // caption

  const r = await say(port, "show washbasin c");
  assert.equal(
    r.reply,
    "Done. The washbasin is now washbasin 3, the Vox Rectangle Vessel. The Vox basin needs a wall-mounted tap, so the tap is now the Vive Wall-Mount Tap too.",
  );
  assert.deepEqual(await unreal.next(), { type: "set", category: "washbasin", value: "C" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "D" });
  await unreal.next(); // caption

  const back = await say(port, "tap a");
  assert.match(back.reply, /washbasin is now the Veil Oval Vessel too/);
  let state = (await (await fetch(`http://localhost:${port}/state`)).json()) as Record<string, string>;
  assert.deepEqual([state.tap, state.washbasin], ["A", "A"]);

  await say(port, "undo");
  state = (await (await fetch(`http://localhost:${port}/state`)).json()) as Record<string, string>;
  assert.deepEqual([state.tap, state.washbasin], ["D", "C"]); // both back in one step
});

test("the round basin fits the deck taps: no pairing", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  assert.equal(
    (await say(port, "the round basin")).reply,
    "Done. The washbasin is now washbasin 2, the Vox Round Vessel.",
  );
  assert.equal((await say(port, "vive deck tap")).reply, "Done. The tap is now tap 3, the Vive Tall Deck Tap.");
  server.close();
});

test("a value an item doesn't have is rejected, not broadcast", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const a = await openClient(port);
  await a.next();
  a.ws.send(JSON.stringify({ type: "set", category: "tap", value: "Z" }));
  assert.equal(((await a.next()) as { type: string }).type, "error");
  a.ws.send(JSON.stringify({ type: "set", category: "tapfinish", value: "Brass" }));
  assert.deepEqual(await a.next(), { type: "set", category: "tapfinish", value: "Brass" });
  a.ws.close();
  server.close();
});

test("end session: room and view back to default, history and questions forgotten, everyone told", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const tv = await openClient(port);
  t.after(() => {
    tv.ws.close();
    server.close();
  });
  await tv.next();
  await say(port, "brass tap", "phone");
  await say(port, "show me option b", "phone"); // leaves a question open
  tv.ws.send(JSON.stringify({ type: "camera", yaw: 40, pitch: 10 }));
  const drain: unknown[] = [];
  for (let i = 0; i < 4; i++) drain.push(await tv.next());
  tv.ws.send(JSON.stringify({ type: "end-session" }));
  const msgs: Array<{ type: string; category?: string; value?: string }> = [];
  for (;;) {
    const m = (await tv.next()) as { type: string };
    msgs.push(m);
    if (m.type === "session-ended") break;
  }
  assert.ok(msgs.some((m) => m.type === "set" && m.category === "tapfinish" && m.value === "Black"));
  assert.ok(msgs.some((m) => m.type === "camera"));
  assert.ok(msgs.some((m) => m.type === "view" && (m as { mode?: string }).mode === "3d")); // back to the 3D room
  assert.ok(
    msgs.some((m) => m.type === "layout" && Object.keys((m as { layout?: object }).layout || { x: 1 }).length === 0),
  ); // 2D moves cleared
  const state = (await (await fetch(`http://localhost:${port}/state`)).json()) as Record<string, string>;
  assert.deepEqual(state, {});
  assert.equal((await say(port, "undo", "phone")).reply, "There's nothing to undo.");
  assert.match((await say(port, "the tap", "phone")).reply, /Purist Wall-Mount Tap/); // the old question is gone: a plain toggle
});

test("the Vox basin also needs the wall tap", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const r = await say(port, "basin c");
  assert.match(r.reply, /Vox basin needs a wall-mounted tap/);
  const back = await say(port, "deck tap");
  assert.match(back.reply, /doesn't fit the Vox basin, so the washbasin is now the Veil Oval Vessel too/);
  server.close();
});
