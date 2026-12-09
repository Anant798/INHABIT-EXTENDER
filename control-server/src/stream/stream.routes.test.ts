// The stream pass-through on its own: its router and upgrade on a real server (random port), in front of a
// stand-in stream server (an HTTP + WebSocket server on another random port) instead of Pixel Streaming.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import WebSocket, { WebSocketServer } from "ws";
import { notFound } from "../core/http";
import { createWsHub } from "../core/ws-hub";
import { NOT_STREAMING, streamController } from "./stream.controller";
import { streamRoutes } from "./stream.routes";
import { StreamUpstream } from "./stream.service";

const listen = async (server: http.Server) => {
  server.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  return (server.address() as AddressInfo).port;
};

// The stand-in stream server: answers every GET with what it was asked, and echoes WebSocket messages.
async function standIn(t: test.TestContext) {
  const seen: Array<{ url: string; host?: string; cookie?: string }> = [];
  const server = http.createServer((req, res) => {
    seen.push({ url: req.url ?? "", host: req.headers.host, cookie: req.headers.cookie });
    res.writeHead(203, { "Content-Type": "text/x-player", "X-From": "stream" }).end(`page ${req.url}`);
  });
  const wss = new WebSocketServer({ server });
  wss.on("connection", (ws, req) => {
    seen.push({ url: req.url ?? "", host: req.headers.host });
    ws.on("message", (m) => ws.send(`echo ${m.toString()}`));
  });
  const port = await listen(server);
  t.after(() => {
    wss.close();
    server.close();
  });
  return { port, seen };
}

async function setup(t: test.TestContext, streamPort: number) {
  const hub = createWsHub();
  const app = express();
  app.use(streamRoutes(streamController(new StreamUpstream(streamPort)), hub));
  app.use(notFound);
  const server = http.createServer(app);
  hub.attach(server);
  const port = await listen(server);
  t.after(() => server.close());
  return port;
}

// A port nothing listens on: one just used and closed.
async function closedPort(): Promise<number> {
  const s = http.createServer();
  const port = await listen(s);
  await new Promise((r) => s.close(r));
  return port;
}

test("stream: GET /stream/... is the stream server's answer as it is, asked at its own path with its Host", async (t) => {
  const up = await standIn(t);
  const port = await setup(t, up.port);
  const r = await fetch(`http://127.0.0.1:${port}/stream/player.html?x=1`, { headers: { Cookie: "a=b" } });
  assert.deepEqual(
    [r.status, r.headers.get("content-type"), r.headers.get("x-from"), await r.text()],
    [203, "text/x-player", "stream", "page /player.html?x=1"],
  );
  assert.deepEqual(up.seen, [{ url: "/player.html?x=1", host: `127.0.0.1:${up.port}`, cookie: "a=b" }]);
});

test("stream: GET only, under /stream/ only", async (t) => {
  const up = await standIn(t);
  const port = await setup(t, up.port);
  for (const [method, url] of [
    ["HEAD", "/stream/"],
    ["POST", "/stream/"],
    ["GET", "/stream"],
    ["GET", "/Stream/"],
  ]) {
    const r = await fetch(`http://127.0.0.1:${port}${url}`, { method });
    assert.deepEqual([r.status, await r.text()], [404, ""], `${method} ${url}`);
  }
  assert.equal(up.seen.length, 0);
});

test("stream: with nothing streaming, 502 and a sentence", async (t) => {
  const port = await setup(t, await closedPort());
  const r = await fetch(`http://127.0.0.1:${port}/stream/`);
  assert.deepEqual([r.status, await r.text()], [502, NOT_STREAMING]);
});

test("stream: a WebSocket under /stream-ws reaches the stream server's root, and messages pass both ways", async (t) => {
  const up = await standIn(t);
  const port = await setup(t, up.port);
  const ws = new WebSocket(`ws://127.0.0.1:${port}/stream-ws`);
  t.after(() => ws.close());
  await new Promise((r, j) => {
    ws.once("open", r);
    ws.once("error", j);
  });
  ws.send("offer");
  assert.equal((await new Promise<WebSocket.RawData>((r) => ws.once("message", r))).toString(), "echo offer");
  assert.deepEqual(up.seen, [{ url: "/", host: `127.0.0.1:${up.port}` }]);
});

test("stream: a WebSocket under /stream-ws with nothing streaming is closed, not left hanging", async (t) => {
  const port = await setup(t, await closedPort());
  const ws = new WebSocket(`ws://127.0.0.1:${port}/stream-ws`);
  const err = await new Promise<Error>((r) => ws.once("error", r));
  assert.match(err.message, /socket hang up|ECONNRESET/);
  t.after(() => ws.terminate());
});
