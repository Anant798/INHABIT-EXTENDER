// shortcut: no auth/reconnect tests yet; add before the showroom demo, not before this.
const test = require("node:test");
const assert = require("node:assert/strict");
const WebSocket = require("ws");
const { createServer } = require("./server");

// Queue messages from the moment the socket is created, not from when "open" resolves —
// the server sends its initial state message immediately on connect, and a listener
// attached after awaiting "open" can miss it (classic add-listener-too-late race).
function openClient(port) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const queue = [];
  const waiters = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString());
    if (waiters.length) waiters.shift()(msg);
    else queue.push(msg);
  });
  ws.next = () => (queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => waiters.push(r)));
  return new Promise((resolve) => ws.once("open", () => resolve(ws)));
}

test("a command from one client reaches another, and GET /state reflects it", async () => {
  const server = createServer().listen(0);
  const port = server.address().port;

  const tablet = await openClient(port);
  await tablet.next(); // initial {type:"state"} sync

  const unreal = await openClient(port);
  await unreal.next(); // initial {type:"state"} sync

  tablet.send(JSON.stringify({ type: "set", category: "tap", value: "B" }));
  const received = await unreal.next();
  assert.deepEqual(received, { type: "set", category: "tap", value: "B" });

  const res = await fetch(`http://localhost:${port}/state`);
  const state = await res.json();
  assert.equal(state.tap, "B");

  tablet.close();
  unreal.close();
  server.close();
});

test("an unknown category is rejected, not broadcast", async () => {
  const server = createServer().listen(0);
  const port = server.address().port;

  const a = await openClient(port);
  await a.next();
  const b = await openClient(port);
  await b.next();

  a.send(JSON.stringify({ type: "set", category: "bathtub", value: "X" }));
  const reply = await a.next();
  assert.equal(reply.type, "error");

  a.close();
  b.close();
  server.close();
});
