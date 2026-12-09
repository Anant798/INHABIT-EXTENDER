// Integration: the server as a whole: replies Express must not change; the WebSocket stays usable after bad JSON. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient } from "./client";

// Express must not change replies (docs/plans/2026-12-modular-refactor.md): same headers, empty 404s, exact paths.
test("Express keeps today's replies: no X-Powered-By or ETag, plain JSON type, empty 404s, exact paths, GET only", async (t) => {
  const server = createServer().listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${(server.address() as { port: number }).port}`;

  for (const url of ["/state", "/catalogue", "/tv"]) {
    const r = await fetch(base + url);
    assert.equal(r.status, 200, url);
    assert.equal(r.headers.get("x-powered-by"), null, url);
    assert.equal(r.headers.get("etag"), null, url);
    await r.arrayBuffer();
  }
  for (const url of ["/state", "/catalogue"])
    assert.equal((await fetch(base + url)).headers.get("content-type"), "application/json", url);

  for (const [method, url] of [
    ["GET", "/nope"],
    ["GET", "/Catalogue"],
    ["GET", "/catalogue/"],
    ["GET", "/State"],
    ["HEAD", "/catalogue"],
    ["POST", "/catalogue"],
    ["DELETE", "/state"],
  ]) {
    const r = await fetch(base + url, { method });
    assert.equal(r.status, 404, `${method} ${url}`);
    assert.equal(r.headers.get("content-type"), null, `${method} ${url}`);
    assert.equal(await r.text(), "", `${method} ${url}`);
  }
});

test("WebSocket: bad JSON is answered with bad_json to the sender, and the connection stays usable", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const a = await openClient(port);
  t.after(() => {
    a.ws.close();
    server.close();
  });
  await a.next();
  a.ws.send("{not json");
  assert.deepEqual(await a.next(), { type: "error", reason: "bad_json" });
  a.ws.send(JSON.stringify({ type: "view", mode: "plan" }));
  assert.deepEqual(await a.next(), { type: "view", mode: "plan" });
});
