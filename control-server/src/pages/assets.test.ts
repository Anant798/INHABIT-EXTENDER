import test from "node:test";
import assert from "node:assert/strict";
import { assetType, byteRange } from "./assets";

test("assetType: known extensions, any case; paths, hidden files and other extensions refused", () => {
  assert.equal(assetType("logo.svg"), "image/svg+xml");
  assert.equal(assetType("intro.MP4"), "video/mp4");
  assert.equal(assetType("plan.json"), "application/json");
  assert.equal(assetType("model3d.js"), "text/javascript; charset=utf-8");
  assert.equal(assetType("tap.glb"), "model/gltf-binary");
  for (const bad of [
    "../src/server.ts",
    "..\\index.html",
    "a/b.svg",
    "a\\b.svg",
    ".hidden.svg",
    "server.ts",
    "x.html",
    "noext",
    "",
    "x.constructor",
    "x.__proto__",
  ]) {
    assert.equal(assetType(bad), null, bad);
  }
});

test("byteRange: one range, open-ended or from the end, clipped to the file; past the end unsatisfiable", () => {
  assert.equal(byteRange(undefined, 1000), null);
  assert.equal(byteRange("bytes=-", 1000), null); // neither end: the whole file
  assert.equal(byteRange("bytes=0-9,20-29", 1000), null); // several ranges: not understood, the whole file
  assert.equal(byteRange("items=0-9", 1000), null);
  assert.deepEqual(byteRange("bytes=0-99", 1000), { start: 0, end: 99 });
  assert.deepEqual(byteRange("bytes=900-", 1000), { start: 900, end: 999 });
  assert.deepEqual(byteRange("bytes=-500", 1000), { start: 500, end: 999 });
  assert.deepEqual(byteRange("bytes=-5000", 1000), { start: 0, end: 999 });
  assert.deepEqual(byteRange("bytes=990-2000", 1000), { start: 990, end: 999 });
  assert.equal(byteRange("bytes=1000-", 1000), "unsatisfiable");
  assert.equal(byteRange("bytes=50-10", 1000), "unsatisfiable");
  assert.equal(byteRange("bytes=0-0", 0), "unsatisfiable"); // an empty file has no bytes to give
});
