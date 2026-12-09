// The pages feature on its own: its router on a real server (random port) over a folder of stand-in pages and
// assets. The real pages are tested from the outside in src/integration/pages.test.ts.
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as http from "http";
import * as os from "os";
import * as path from "path";
import type { AddressInfo } from "net";
import express from "express";
import { notFound } from "../core/http";
import { pagesController } from "./pages.controller";
import { pagesRouter } from "./pages.routes";
import { PagesService } from "./pages.service";

async function setup(t: test.TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-pages-"));
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "index.html"), "<p>phone</p>");
  fs.writeFileSync(path.join(dir, "tv.html"), "<p>tv</p>");
  fs.writeFileSync(path.join(dir, "assets", "clip.mp4"), Buffer.from("0123456789"));
  fs.writeFileSync(path.join(dir, "assets", "secret.ts"), "no");
  const app = express();
  app.set("strict routing", true);
  app.set("case sensitive routing", true);
  app.use(pagesRouter(pagesController(new PagesService({ pages: dir, assets: path.join(dir, "assets") }))));
  app.use(notFound);
  const server = http.createServer(app).listen(0);
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  return async (url: string, init?: RequestInit) => {
    const r = await fetch(base + url, init);
    return { status: r.status, headers: r.headers, body: await r.text() };
  };
}

test("pages: the phone page at / and /index.html, the TV page at /tv and /tv.html, as HTML", async (t) => {
  const get = await setup(t);
  for (const [url, body] of [
    ["/", "<p>phone</p>"],
    ["/index.html", "<p>phone</p>"],
    ["/tv", "<p>tv</p>"],
    ["/tv.html", "<p>tv</p>"],
  ]) {
    const r = await get(url);
    assert.deepEqual([r.status, r.headers.get("content-type"), r.body], [200, "text/html; charset=utf-8", body], url);
  }
});

test("pages: GET only, exact paths: HEAD, /tv/, /TV and other methods are empty 404s", async (t) => {
  const get = await setup(t);
  for (const [method, url] of [
    ["HEAD", "/"],
    ["HEAD", "/tv"],
    ["HEAD", "/assets/clip.mp4"],
    ["GET", "/tv/"],
    ["GET", "/TV"],
    ["POST", "/"],
    ["GET", "/Assets/clip.mp4"],
  ]) {
    const r = await get(url, { method });
    assert.deepEqual([r.status, r.body], [404, ""], `${method} ${url}`);
  }
});

test("pages: an asset whole, with its type, length and Accept-Ranges; a query is ignored", async (t) => {
  const get = await setup(t);
  for (const url of ["/assets/clip.mp4", "/assets/clip.mp4?v=2", "/assets/cl%69p.mp4"]) {
    const r = await get(url);
    assert.deepEqual(
      [
        r.status,
        r.headers.get("content-type"),
        r.headers.get("content-length"),
        r.headers.get("accept-ranges"),
        r.body,
      ],
      [200, "video/mp4", "10", "bytes", "0123456789"],
      url,
    );
  }
});

test("pages: a range gives 206 with its bytes; past the end 416 with the size", async (t) => {
  const get = await setup(t);
  const part = await get("/assets/clip.mp4", { headers: { Range: "bytes=2-4" } });
  assert.deepEqual(
    [part.status, part.headers.get("content-range"), part.headers.get("content-length"), part.body],
    [206, "bytes 2-4/10", "3", "234"],
  );
  const tail = await get("/assets/clip.mp4", { headers: { Range: "bytes=-3" } });
  assert.deepEqual([tail.status, tail.body], [206, "789"]);
  const past = await get("/assets/clip.mp4", { headers: { Range: "bytes=10-" } });
  assert.deepEqual([past.status, past.headers.get("content-range"), past.body], [416, "bytes */10", ""]);
});

test("pages: nothing outside the folder, no unknown types, a bad escape is a 400", async (t) => {
  const get = await setup(t);
  for (const url of [
    "/assets/..%2Findex.html",
    "/assets/..%5Ctv.html",
    "/assets/secret.ts",
    "/assets/missing.mp4",
    "/assets/",
    "/assets/.mp4",
  ]) {
    assert.deepEqual([(await get(url)).status, (await get(url)).body], [404, ""], url);
  }
  assert.deepEqual([(await get("/assets/%E0%A4%A")).status, (await get("/assets/%E0%A4%A")).body], [400, ""]);
});
