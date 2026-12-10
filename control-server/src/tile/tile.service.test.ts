import test from "node:test";
import assert from "node:assert/strict";
import { TileSession } from "./tile.service";

const png = Buffer.from("a png");

test("tile: off at first, and no picture", () => {
  const s = new TileSession();
  assert.deepEqual(s.message(), { type: "tile", on: false, image: "/tile-image" });
  assert.equal(s.image(), null);
});

test("tile: refused while no picture is uploaded; on with the picture's version and defaults after one", () => {
  const s = new TileSession();
  assert.equal(s.show({ type: "tile", on: true }), false);
  assert.deepEqual(s.message(), { type: "tile", on: false, image: "/tile-image" });
  assert.equal(s.upload(png, "image/png"), 1);
  assert.deepEqual(s.image(), { data: png, type: "image/png" });
  assert.equal(s.show({ type: "tile", on: true, w: 300 }), true);
  assert.deepEqual(s.message(), {
    type: "tile",
    on: true,
    v: 1,
    w: 300,
    h: 600,
    grout: 0,
    groutColor: "#999999",
    roughness: 0.3,
    luster: 0,
    brightness: 1,
    image: "/tile-image",
  });
});

test("tile: a new picture is a new version once a tile message comes", () => {
  const s = new TileSession();
  s.upload(png, "image/png");
  s.show({ type: "tile", on: true });
  assert.equal(s.upload(Buffer.from("jpeg"), "image/jpeg"), 2);
  assert.equal(s.message().v, 1, "the walls still show the first until told");
  s.show({ type: "tile", on: true });
  assert.equal(s.message().v, 2);
});

test("tile: off keeps the picture; clear says whether it was on", () => {
  const s = new TileSession();
  s.upload(png, "image/png");
  s.show({ type: "tile", on: true });
  assert.equal(s.show({ type: "tile", on: false, w: 5 }), true);
  assert.equal(s.message().on, false);
  assert.notEqual(s.image(), null);
  assert.equal(s.clear(), false);
  s.show({ type: "tile", on: true });
  assert.equal(s.clear(), true);
  assert.equal(s.message().on, false);
});

test("tile: reset turns it off and forgets the picture; versions keep counting", () => {
  const s = new TileSession();
  s.upload(png, "image/png");
  s.show({ type: "tile", on: true });
  s.reset();
  assert.deepEqual(s.message(), { type: "tile", on: false, image: "/tile-image" });
  assert.equal(s.image(), null);
  assert.equal(s.show({ type: "tile", on: true }), false);
  assert.equal(s.upload(png, "image/png"), 2);
});
