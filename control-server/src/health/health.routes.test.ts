import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { validate } from "../core/validate";
import { healthRouter } from "./health.routes";
import { createHealthService } from "./health.service";

test("GET /health: 200, plain JSON matching the schema; HEAD gives the status alone", async (t) => {
  const app = express();
  app.use(healthRouter(createHealthService({ version: "0.0.1", now: () => 0 })));
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  const r = await fetch(`${base}/health`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.deepEqual(validate("health/health.schema.json", await r.json(), "GET /health"), {
    status: "ok",
    version: "0.0.1",
    uptime: 0,
  });

  const head = await fetch(`${base}/health`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});
