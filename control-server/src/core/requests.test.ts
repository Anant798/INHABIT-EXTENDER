import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { errorHandler } from "./errors";
import { createLogger } from "./logger";
import { requestLevel, requestLog } from "./requests";

test("requestLevel: health never logged; 5xx error, 4xx warn; files and the stream quiet when they work", () => {
  const cases: Array<[string, number, string | null]> = [
    ["/health", 200, null],
    ["/health", 500, null],
    ["/catalogue", 200, "info"],
    ["/", 304, "info"],
    ["/nope", 404, "warn"],
    ["/voice", 413, "warn"],
    ["/voice", 500, "error"],
    ["/assets/intro.mp4", 206, "debug"],
    ["/assets/missing.png", 404, "warn"],
    ["/stream/player.html", 200, "debug"],
    ["/stream/", 502, "error"],
    ["/healthz", 200, "info"],
  ];
  for (const [path, status, level] of cases) assert.equal(requestLevel(path, status), level, `${path} ${status}`);
});

// A real server with requestLog first, a few routes and the error handler; the log lines are collected.
async function serve(t: test.TestContext) {
  const lines: Array<Record<string, unknown>> = [];
  const log = createLogger("debug", { write: (s: string) => void lines.push(JSON.parse(s)) });
  let n = 0;
  let clock = 1000;
  const app = express();
  app.use(requestLog(log, { newId: () => `id-${++n}`, now: () => (clock += 7) }));
  app.get("/ok", (_req, res) => void res.end("ok"));
  app.get("/health", (_req, res) => void res.end("ok"));
  app.get("/assets/a.png", (_req, res) => void res.end("png"));
  app.get("/boom", () => {
    throw new Error("boom");
  });
  app.get("/hang", () => {
    /* never answers: the client gives up */
  });
  app.use((_req, res) => void res.writeHead(404).end());
  app.use(errorHandler(log));
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  // A line is written when its response closes, just after the client has the reply: wait for `count` lines.
  const settle = async (count: number) => {
    for (let i = 0; i < 200 && lines.length < count; i++) await new Promise((r) => setTimeout(r, 5));
  };
  return { base, lines, settle };
}

test("requestLog: every reply carries its id; one line per request with method, path, status and duration", async (t) => {
  const { base, lines, settle } = await serve(t);
  const ok = await fetch(base + "/ok?x=1");
  assert.equal(ok.headers.get("x-request-id"), "id-1");
  assert.equal(await ok.text(), "ok");
  const missing = await fetch(base + "/nope");
  assert.equal(missing.headers.get("x-request-id"), "id-2");
  await settle(2);
  assert.deepEqual(
    lines.map(({ level, requestId, method, path, status, ms, msg }) => ({
      level,
      requestId,
      method,
      path,
      status,
      ms,
      msg,
    })),
    [
      { level: 30, requestId: "id-1", method: "GET", path: "/ok", status: 200, ms: 7, msg: "Request" },
      { level: 40, requestId: "id-2", method: "GET", path: "/nope", status: 404, ms: 7, msg: "Request" },
    ],
  );
});

test("requestLog: health checks aren't logged, files are at debug; a 500's report carries the request id", async (t) => {
  const { base, lines, settle } = await serve(t);
  assert.equal((await fetch(base + "/health")).status, 200);
  assert.equal((await fetch(base + "/assets/a.png")).status, 200);
  const boom = await fetch(base + "/boom");
  assert.equal(boom.status, 500);
  assert.equal(boom.headers.get("x-request-id"), "id-3");
  await settle(3);
  assert.deepEqual(
    lines.map((l) => [l.level, l.requestId, l.path, l.msg]),
    [
      [20, "id-2", "/assets/a.png", "Request"],
      [50, "id-3", "/boom", "Request failed"],
      [50, "id-3", "/boom", "Request"],
    ],
  );
});

test("requestLog: a request the client gave up on is logged, marked aborted", async (t) => {
  const { base, lines, settle } = await serve(t);
  const gaveUp = new AbortController();
  const pending = fetch(base + "/hang", { signal: gaveUp.signal });
  await new Promise((r) => setTimeout(r, 50));
  gaveUp.abort();
  await assert.rejects(pending);
  await settle(1);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].path, "/hang");
  assert.equal(lines[0].aborted, true);
});
