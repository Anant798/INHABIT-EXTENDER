// How app.ts wires the features together, seen from a screen: the order of the messages that several features
// send for one command. The listeners' subscription order in app.ts decides it.
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { CATEGORIES } from "./catalogue";
import { createServer } from "./app";

test("app: end-session sends a set per item, then headtrack, angle, water, tap, tile, camera, view, layout, room, moves, and session-ended last", async (t) => {
  const server = createServer().listen(0);
  await new Promise((r) => server.once("listening", r));
  const ws = new WebSocket(`ws://localhost:${(server.address() as AddressInfo).port}`);
  t.after(() => {
    ws.close();
    server.close();
  });
  const types: string[] = [];
  const ended = new Promise<void>((resolve) =>
    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString()) as { type: string };
      types.push(m.type);
      if (m.type === "session-ended") resolve();
    }),
  );
  await new Promise((r) => ws.once("open", r));
  ws.send(JSON.stringify({ type: "end-session" }));
  await ended;
  assert.deepEqual(types, [
    "state",
    ...CATEGORIES.map(() => "set"),
    "headtrack",
    "angle",
    "water",
    "tap",
    "tile",
    "camera",
    "view",
    "layout",
    "room",
    "moves",
    "session-ended",
  ]);
});

test("app: end-session forgets an open voice question", async (t) => {
  const server = createServer().listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const ws = new WebSocket(base.replace("http", "ws"));
  t.after(() => {
    ws.close();
    server.close();
  });
  const say = async (text: string) => {
    const r = await fetch(`${base}/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    return ((await r.json()) as { command?: unknown }).command;
  };
  await new Promise((r) => ws.once("open", r));
  await say("show me option c");
  const ended = new Promise<void>((resolve) =>
    ws.on("message", (raw) => {
      if ((JSON.parse(raw.toString()) as { type: string }).type === "session-ended") resolve();
    }),
  );
  ws.send(JSON.stringify({ type: "end-session" }));
  await ended;
  assert.deepEqual(await say("the tap"), { type: "set", category: "tap", value: "B" }); // a plain step, not the forgotten "c"
});
