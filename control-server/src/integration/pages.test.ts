// Integration: the pages and their assets over the wire. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { standInBuild } from "./client";

test("assets: served with ranges, nothing outside the folder", async (t) => {
  const server = createServer({ pagesBuild: standInBuild(t) }).listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${(server.address() as { port: number }).port}`;

  for (const [url, type] of [
    ["/", "text/html"],
    ["/tv", "text/html"],
    ["/app/tv-test.js", "text/javascript"],
    ["/assets/upload.js", "text/javascript"],
    ["/assets/intro-vertical.mp4", "video/mp4"],
  ]) {
    const r = await fetch(base + url);
    assert.equal(r.status, 200, url);
    assert.match(r.headers.get("content-type") || "", new RegExp(type), url);
    await r.arrayBuffer();
  }
  const logo = await fetch(`${base}/assets/logo.svg`);
  assert.equal(logo.status, 200);
  assert.equal(logo.headers.get("content-type"), "image/svg+xml");

  const part = await fetch(`${base}/assets/intro-landscape.mp4`, { headers: { Range: "bytes=0-99" } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  assert.match(part.headers.get("content-range") || "", /^bytes 0-99\/\d+$/);

  for (const bad of [
    "/assets/..%2Fsrc%2Fserver.ts",
    "/assets/..%5Cindex.html",
    "/assets/missing.svg",
    "/assets/%E0%A4%A",
  ]) {
    assert.ok([400, 404].includes((await fetch(base + bad)).status), bad);
  }
  assert.equal(
    (await fetch(`${base}/assets/intro-landscape.mp4`, { headers: { Range: "bytes=999999999-" } })).status,
    416,
  );
});
