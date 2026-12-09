import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { SECURITY_HEADERS, securityHeaders } from "./security";

test("securityHeaders: set on every reply except the stream pass-through's, whose own headers stay", async (t) => {
  const app = express();
  app.use(securityHeaders());
  app.get("/page", (_req, res) => void res.end("page"));
  app.get("/stream/player.html", (_req, res) => void res.writeHead(200, { "X-Frame-Options": "DENY" }).end("player"));
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  const page = await fetch(base + "/page");
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) assert.equal(page.headers.get(name), value, name);
  assert.equal(await page.text(), "page");

  const player = await fetch(base + "/stream/player.html");
  assert.equal(player.headers.get("x-frame-options"), "DENY");
  assert.equal(player.headers.get("x-content-type-options"), null);
  assert.equal(player.headers.get("referrer-policy"), null);
});
