import test from "node:test";
import assert from "node:assert/strict";
import { upgradeRequest, upstreamHeaders, upstreamPath } from "./upstream";

test("upstreamPath: /stream taken off, the query kept, the root for nothing left", () => {
  assert.equal(upstreamPath("/stream/player.html?hoveringMouse=true"), "/player.html?hoveringMouse=true");
  assert.equal(upstreamPath("/stream/"), "/");
  assert.equal(upstreamPath("/stream"), "/");
});

test("upstreamHeaders: the same headers, Host naming the stream server", () => {
  assert.deepEqual(upstreamHeaders({ host: "abc.trycloudflare.com", accept: "text/html" }, 8080), {
    host: "127.0.0.1:8080",
    accept: "text/html",
  });
});

test("upgradeRequest: the same upgrade at the root, headers in order and spelling, Host replaced", () => {
  const raw = ["Host", "abc.example", "Upgrade", "websocket", "Connection", "Upgrade", "Sec-WebSocket-Key", "k=="];
  assert.equal(
    upgradeRequest(raw, 8080),
    "GET / HTTP/1.1\r\nHost: 127.0.0.1:8080\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: k==\r\n\r\n",
  );
});
