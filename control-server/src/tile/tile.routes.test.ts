// The custom wall tile on its own: POST and GET /tile-image and the tile message on a real server (random port),
// without the rest of the server. The whole server is tested from the outside in src/integration/tile.test.ts.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import WebSocket from "ws";
import { createLogger } from "../core/logger";
import { validate } from "../core/validate";
import { createWsHub } from "../core/ws-hub";
import { tileController } from "./tile.controller";
import { tileRouter } from "./tile.routes";
import { TileSession } from "./tile.service";

/** A JPEG as far as the server can tell: its first two bytes, and long enough. */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]);
const OFF = { type: "tile", on: false, image: "/tile-image" };

async function setup(t: test.TestContext) {
  const hub = createWsHub();
  const errors: Array<Record<string, unknown>> = [];
  const log = createLogger("error", { write: (s: string) => void errors.push(JSON.parse(s)) });
  const tile = tileController(new TileSession(), hub);
  const app = express();
  app.use(tileRouter(tile, hub, log));
  app.use((_req, res) => void res.writeHead(404).end());
  const server = http.createServer(app);
  hub.attach(server);
  server.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const clients: WebSocket[] = [];
  t.after(() => {
    for (const c of clients) c.close();
    server.close();
  });
  const connect = async () => {
    const ws = new WebSocket(base.replace("http", "ws"));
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
  const upload = async (body: Buffer, type?: string) => {
    const r = await fetch(`${base}/tile-image`, {
      method: "POST",
      headers: type ? { "Content-Type": type } : {},
      body,
    });
    assert.equal(r.headers.get("content-type"), "application/json");
    const json = (await r.json()) as Record<string, unknown>;
    validate(r.status === 200 ? "tile/upload.schema.json" : "common/error.schema.json", json, "the reply");
    return { status: r.status, body: json };
  };
  return { tile, base, connect, upload, errors };
}

test("POST /tile-image: a PNG or a JPEG is kept, each a new version; GET gives it back as it came, never cached", async (t) => {
  const { base, upload } = await setup(t);
  assert.equal((await fetch(`${base}/tile-image`)).status, 404, "nothing uploaded yet");
  assert.deepEqual(await upload(PNG, "image/png"), { status: 200, body: { v: 1 } });
  assert.deepEqual(await upload(JPEG, "image/jpeg; charset=binary"), { status: 200, body: { v: 2 } });
  const r = await fetch(`${base}/tile-image?v=2`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/jpeg");
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), JPEG);
});

test("POST /tile-image: another type, or bytes that aren't the type they say, are refused 415", async (t) => {
  const { base, upload } = await setup(t);
  for (const type of [undefined, "image/gif", "application/octet-stream", "text/plain"]) {
    assert.deepEqual(await upload(JPEG, type), {
      status: 415,
      body: { message: "Upload a PNG or JPEG picture of the tile.", code: "UNSUPPORTED_TYPE", details: [] },
    });
  }
  for (const [body, type] of [
    [PNG, "image/jpeg"],
    [JPEG, "image/png"],
    [JPEG.subarray(0, 50), "image/jpeg"],
    [Buffer.alloc(300), "image/png"],
  ] as const) {
    assert.deepEqual(await upload(body, type), {
      status: 415,
      body: { message: "That file isn't a PNG or JPEG picture.", code: "UNSUPPORTED_TYPE", details: [] },
    });
  }
  assert.equal((await fetch(`${base}/tile-image`)).status, 404, "nothing kept");
});

test("POST /tile-image: over 10 MB is cut off (413 if the reply gets out), and nothing is kept", async (t) => {
  const { base } = await setup(t);
  const big = Buffer.concat([JPEG, Buffer.alloc(10 * 1024 * 1024)]);
  const r = await fetch(`${base}/tile-image`, {
    method: "POST",
    headers: { "Content-Type": "image/jpeg" },
    body: big,
  }).catch(
    () => null, // the server may cut it off
  );
  if (r) {
    assert.equal(r.status, 413);
    assert.deepEqual(await r.json(), {
      message: "That picture is over 10 MB.",
      code: "PAYLOAD_TOO_LARGE",
      details: [],
    });
  }
  assert.equal((await fetch(`${base}/tile-image`)).status, 404);
});

test("tile: refused while no picture is uploaded; then on, with the defaults, to every screen", async (t) => {
  const { tile, connect, upload } = await setup(t);
  const a = await connect();
  const b = await connect();
  a.send({ type: "tile", on: true });
  assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: { type: "tile", on: true } });
  await upload(JPEG, "image/jpeg");
  a.send({ type: "tile", on: true, extra: 1 });
  const on = {
    type: "tile",
    on: true,
    v: 1,
    w: 600,
    h: 600,
    grout: 0,
    groutColor: "#999999",
    roughness: 0.3,
    luster: 0,
    brightness: 1,
    image: "/tile-image",
  };
  assert.deepEqual(await a.next(), on);
  assert.deepEqual(await b.next(), on, "b saw none of a's error");
  assert.deepEqual(tile.state(), { tile: on });
  b.send({ type: "tile", on: false });
  assert.deepEqual(await a.next(), OFF);
  assert.deepEqual(tile.state(), { tile: OFF });
});

test("tile: every number is checked against the room's limits; the edges are fine", async (t) => {
  const { connect, upload } = await setup(t);
  await upload(JPEG, "image/jpeg");
  const a = await connect();
  const edges = { w: 20, h: 2400, grout: 30, groutColor: "#A0B0c0", roughness: 1, luster: 0, brightness: 0.2 };
  a.send({ type: "tile", on: true, ...edges });
  assert.deepEqual(await a.next(), { type: "tile", on: true, v: 1, ...edges, image: "/tile-image" });
  for (const bad of [
    { w: 5 },
    { h: 5000 },
    { grout: -1 },
    { grout: 31 },
    { roughness: 1.1 },
    { luster: "x" },
    { brightness: 0 },
    { groutColor: "red" },
    { groutColor: "#12345" },
    { w: null },
  ]) {
    const msg = { type: "tile", on: true, ...bad };
    a.send(msg);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: msg }, JSON.stringify(bad));
  }
  for (const bad of [{ type: "tile" }, { type: "tile", on: "on" }]) {
    a.send(bad);
    assert.deepEqual(await a.next(), { type: "error", reason: "bad_command", received: bad });
  }
});

test("tile: a catalogue wall tile chosen or undone turns it off (told once); other items leave it on", async (t) => {
  const { tile, connect, upload } = await setup(t);
  await upload(PNG, "image/png");
  const a = await connect();
  a.send({ type: "tile", on: true });
  await a.next();
  tile.onChanged({ categories: ["tap", "tapfinish"] });
  assert.equal(tile.state().tile.on, true);
  tile.onChanged({ categories: ["walltile"] });
  assert.deepEqual(await a.next(), OFF);
  tile.onChanged({ categories: ["walltile"] }); // already off: nothing sent
  a.send({ type: "tile", on: false }); // the next message a sees is this one's
  assert.deepEqual(await a.next(), OFF);
});

test("tile: at the end of a session it goes off and the picture is forgotten", async (t) => {
  const { tile, base, connect, upload } = await setup(t);
  await upload(PNG, "image/png");
  const a = await connect();
  a.send({ type: "tile", on: true, w: 300 });
  await a.next();
  tile.onSessionEnded();
  assert.deepEqual(await a.next(), OFF);
  assert.equal((await fetch(`${base}/tile-image`)).status, 404);
  a.send({ type: "tile", on: true });
  assert.equal(((await a.next()) as { type: string }).type, "error", "no picture any more");
  assert.deepEqual(await upload(PNG, "image/png"), { status: 200, body: { v: 2 } });
});
