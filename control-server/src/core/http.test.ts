import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import type express from "express";
import { rawBody, readBody, sendJson, notFound } from "./http";
import { PayloadTooLarge } from "./errors";

// A real server on a random port with one handler, closed after the test.
async function serve(t: test.TestContext, handler: http.RequestListener): Promise<string> {
  const server = http.createServer(handler).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

test("sendJson: the status, application/json without a charset, the body as JSON", async (t) => {
  const base = await serve(t, (_req, res) => sendJson(res, 201, { a: [1, "x"] }));
  const r = await fetch(base);
  assert.equal(r.status, 201);
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.equal(r.headers.get("etag"), null);
  assert.deepEqual(await r.json(), { a: [1, "x"] });
});

test("notFound: an empty 404", async (t) => {
  const base = await serve(t, notFound);
  const r = await fetch(base + "/anything");
  assert.equal(r.status, 404);
  assert.equal(r.headers.get("content-type"), null);
  assert.equal(await r.text(), "");
});

test("readBody: the whole body under the limit; PayloadTooLarge past it", async (t) => {
  const results: Array<number | string> = [];
  const base = await serve(t, (req, res) => {
    readBody(req, 10).then(
      (b) => {
        results.push(b.length);
        res.end();
      },
      (e) => {
        results.push(e instanceof PayloadTooLarge ? "too_large" : String(e));
        res.end();
      },
    );
  });
  await fetch(base, { method: "POST", body: "0123456789" });
  await fetch(base, { method: "POST", body: "01234567890" }).catch(() => undefined); // the server may cut it off
  assert.deepEqual(results, [10, "too_large"]);
});

test("rawBody: the body as a Buffer in req.body, whatever its type; past the limit the route's old reply", async (t) => {
  const seen: unknown[] = [];
  const middleware = rawBody({ limit: 10, tooLarge: { error: "too_large" } });
  const base = await serve(t, (req, res) => {
    middleware(req as express.Request, res as express.Response, (err?: unknown) => {
      seen.push(err === undefined ? (req as express.Request).body : err);
      res.end();
    });
  });
  await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: "0123456789" });
  await fetch(base, { method: "POST", body: "01234567890" }).catch(() => undefined); // the server may cut it off
  assert.deepEqual(seen[0], Buffer.from("0123456789"));
  assert.ok(seen[1] instanceof PayloadTooLarge);
  assert.deepEqual(seen[1].reply, { error: "too_large" });
});
