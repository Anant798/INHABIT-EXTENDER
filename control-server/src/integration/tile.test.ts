// Integration: the custom wall tile over the wire. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient } from "./client";

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const OFF = { type: "tile", on: false, image: "/tile-image" };

test("the custom tile: uploaded, put on the walls, kept for new screens, cleared by a catalogue tile and by its undo, off and forgotten after end-session", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const base = `http://localhost:${port}`;
  const a = await openClient(port);
  t.after(() => {
    a.ws.close();
    server.close();
  });
  assert.deepEqual(((await a.next()) as { tile: unknown }).tile, OFF);

  const up = await fetch(`${base}/tile-image`, {
    method: "POST",
    headers: { "Content-Type": "image/jpeg" },
    body: JPEG,
  });
  assert.deepEqual(await up.json(), { v: 1 });
  a.ws.send(JSON.stringify({ type: "tile", on: true, w: 300, h: 150, grout: 2 }));
  const on = (await a.next()) as Record<string, unknown>;
  assert.deepEqual([on.on, on.v, on.w, on.h, on.grout], [true, 1, 300, 150, 2]);

  const b = await openClient(port);
  t.after(() => b.ws.close());
  assert.deepEqual(((await b.next()) as { tile: unknown }).tile, on);
  const got = await fetch(`${base}/tile-image?v=1`);
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), JPEG);

  // A catalogue tile replaces it: its set first, then the tile off.
  a.ws.send(JSON.stringify({ type: "set", category: "walltile", value: "Grey" }));
  assert.deepEqual(await a.next(), { type: "set", category: "walltile", value: "Grey" });
  assert.deepEqual(await a.next(), OFF);
  // Another item leaves it on; so does undoing that item. Undoing the wall tile clears it again.
  a.ws.send(JSON.stringify({ type: "tile", on: true }));
  assert.equal(((await a.next()) as { on: boolean }).on, true);
  a.ws.send(JSON.stringify({ type: "set", category: "tap", value: "B" }));
  assert.deepEqual(await a.next(), { type: "set", category: "tap", value: "B" });
  a.ws.send(JSON.stringify({ type: "undo" }));
  assert.deepEqual(await a.next(), { type: "set", category: "tap", value: "A" });
  a.ws.send(JSON.stringify({ type: "undo" }));
  assert.deepEqual(await a.next(), { type: "set", category: "walltile", value: "Beige" });
  assert.deepEqual(await a.next(), OFF);

  a.ws.send(JSON.stringify({ type: "tile", on: true }));
  await a.next();
  a.ws.send(JSON.stringify({ type: "end-session" }));
  const ended: Array<{ type: string }> = [];
  for (;;) {
    const m = (await a.next()) as { type: string };
    ended.push(m);
    if (m.type === "session-ended") break;
  }
  assert.deepEqual(
    ended.filter((m) => m.type === "tile"),
    [OFF],
  );
  assert.equal((await fetch(`${base}/tile-image`)).status, 404);
});
