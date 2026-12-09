import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import {
  BadRequest,
  PayloadTooLarge,
  UnsupportedType,
  Unprocessable,
  ServiceUnavailable,
  type HttpError,
  errorBody,
  errorHandler,
  oldReply,
} from "./errors";
import { createLogger } from "./logger";

test("typed errors: status and stable code", () => {
  const cases: Array<[HttpError, number, string]> = [
    [new BadRequest("x"), 400, "BAD_REQUEST"],
    [new PayloadTooLarge("x"), 413, "PAYLOAD_TOO_LARGE"],
    [new UnsupportedType("x"), 415, "UNSUPPORTED_TYPE"],
    [new Unprocessable("x"), 422, "UNPROCESSABLE"],
    [new ServiceUnavailable("x"), 503, "SERVICE_UNAVAILABLE"],
  ];
  for (const [err, status, code] of cases) {
    assert.equal(err.status, status);
    assert.equal(err.code, code);
    assert.equal(err.name, err.constructor.name);
  }
});

test("errorBody: typed errors keep their message and details; anything else is a 500 that says nothing inside", () => {
  assert.deepEqual(errorBody(new BadRequest("No text.", [{ field: "text" }])), {
    status: 400,
    body: { message: "No text.", code: "BAD_REQUEST", details: [{ field: "text" }] },
  });
  const unknown = errorBody(new Error("ENOENT /secret/path"));
  assert.equal(unknown.status, 500);
  assert.equal(unknown.body.code, "INTERNAL");
  assert.doesNotMatch(unknown.body.message, /secret/);
});

test("errorHandler: answers typed errors as JSON; reports unknown ones, once", async (t) => {
  const lines: Array<Record<string, unknown>> = [];
  const log = createLogger("info", { write: (s: string) => void lines.push(JSON.parse(s)) });
  const app = express();
  app.get("/bad", () => {
    throw new BadRequest("Bad input.");
  });
  app.get("/boom", () => {
    throw new Error("boom");
  });
  app.use(errorHandler(log));
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  const bad = await fetch(`${base}/bad`);
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("content-type"), "application/json");
  assert.deepEqual(await bad.json(), { message: "Bad input.", code: "BAD_REQUEST", details: [] });
  assert.equal(lines.length, 0); // a client mistake is not a server error

  const boom = await fetch(`${base}/boom`);
  assert.equal(boom.status, 500);
  assert.equal(((await boom.json()) as { code: string }).code, "INTERNAL");
  assert.equal(lines.length, 1);
  assert.equal(lines[0].level, 50);
  assert.equal(lines[0].path, "/boom");
});

test("errorHandler: an old route's errors keep their old bodies, its own 500 and log message", async (t) => {
  const lines: Array<Record<string, unknown>> = [];
  const log = createLogger("info", { write: (s: string) => void lines.push(JSON.parse(s)) });
  const app = express();
  app.get("/old", () => {
    throw oldReply(new BadRequest("No text."), { error: "text_required" });
  });
  app.get("/boom", () => {
    throw new Error("boom");
  });
  app.use(errorHandler(log, { what: "Voice request failed", internal: { error: "internal" } }));
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  const old = await fetch(`${base}/old`);
  assert.equal(old.status, 400);
  assert.deepEqual(await old.json(), { error: "text_required" });
  const boom = await fetch(`${base}/boom`);
  assert.equal(boom.status, 500);
  assert.deepEqual(await boom.json(), { error: "internal" });
  assert.deepEqual(
    lines.map((l) => l.msg),
    ["Voice request failed"],
  );
});
