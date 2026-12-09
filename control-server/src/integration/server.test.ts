// Integration: the server as a whole: replies Express must not change; the WebSocket stays usable after bad JSON. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient, standInTvBuild } from "./client";

// Express must not change replies (docs/plans/2026-12-modular-refactor.md): same headers, empty 404s, exact paths.
test("Express keeps today's replies: no X-Powered-By or ETag, plain JSON type, empty 404s, exact paths, GET only", async (t) => {
  const server = createServer({ tvBuild: standInTvBuild(t) }).listen(0);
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

test("every HTTP reply carries its own request id, whatever the route or status", async (t) => {
  const server = createServer().listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  const ids = new Set<string>();
  for (const [method, url] of [
    ["GET", "/state"],
    ["GET", "/health"],
    ["GET", "/assets/logo.svg"],
    ["GET", "/nope"],
    ["POST", "/voice"],
  ]) {
    const r = await fetch(base + url, { method });
    await r.arrayBuffer();
    const id = r.headers.get("x-request-id") ?? "";
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, `${method} ${url}`);
    ids.add(id);
  }
  assert.equal(ids.size, 5);
});

test("security headers on the server's own replies, none on the room's picture passed through", async (t) => {
  const server = createServer({ tvBuild: standInTvBuild(t) }).listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  for (const url of ["/", "/tv", "/state", "/catalogue", "/assets/logo.svg", "/app/tv-test.js", "/nope"]) {
    const r = await fetch(base + url);
    await r.arrayBuffer();
    assert.equal(r.headers.get("x-content-type-options"), "nosniff", url);
    assert.equal(r.headers.get("x-frame-options"), "SAMEORIGIN", url);
    assert.equal(r.headers.get("referrer-policy"), "same-origin", url);
    // Only the TV page has a Content-Security-Policy (the phone page still runs inline scripts).
    assert.equal(r.headers.get("content-security-policy") !== null, url === "/tv", url);
  }
  const stream = await fetch(base + "/stream/"); // nothing streaming in tests: the pass-through's own 502
  await stream.arrayBuffer();
  assert.equal(stream.status, 502);
  for (const name of ["x-content-type-options", "x-frame-options", "referrer-policy"])
    assert.equal(stream.headers.get(name), null, name);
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
