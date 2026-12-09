// Integration: GET /health over the wire. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";

test("GET /health: the server is up, with its version", async (t) => {
  const server = createServer().listen(0);
  t.after(() => server.close());
  const r = await fetch(`http://localhost:${(server.address() as { port: number }).port}/health`);
  assert.equal(r.status, 200);
  const body = (await r.json()) as { status: string; version: string; uptime: number };
  assert.equal(body.status, "ok");
  assert.match(body.version, /^\d+\.\d+\.\d+/);
  assert.ok(Number.isInteger(body.uptime) && body.uptime >= 0);
});
