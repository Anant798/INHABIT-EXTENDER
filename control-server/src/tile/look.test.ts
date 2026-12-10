import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LOOK, isPicture, pictureType, tileLook } from "./look";

test("tile look: the numbers not given take their defaults", () => {
  assert.deepEqual(tileLook({ type: "tile", on: true }, 3), {
    on: true,
    v: 3,
    w: 600,
    h: 600,
    grout: 0,
    groutColor: "#999999",
    roughness: 0.3,
    luster: 0,
    brightness: 1,
  });
});

test("tile look: every number given is kept as it came", () => {
  const look = { w: 300, h: 900, grout: 3, groutColor: "#A0B0c0", roughness: 0.8, luster: 0.5, brightness: 1.4 };
  assert.deepEqual(tileLook({ type: "tile", on: true, ...look }, 1), { on: true, v: 1, ...look });
  assert.deepEqual(tileLook({ type: "tile", on: true, grout: 2 }, 2), { ...DEFAULT_LOOK, on: true, v: 2, grout: 2 });
});

test("picture type: PNG or JPEG, parameters ignored, anything else null", () => {
  assert.equal(pictureType("image/png"), "image/png");
  assert.equal(pictureType("image/jpeg; q=1"), "image/jpeg");
  for (const t of [undefined, "", "image/gif", "image/webp", "application/pdf", "IMAGE/PNG"])
    assert.equal(pictureType(t), null);
});

test("picture bytes: a PNG's signature, a JPEG's start, 100 bytes at least", () => {
  const png = Buffer.alloc(120);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  const jpeg = Buffer.alloc(120);
  jpeg[0] = 0xff;
  jpeg[1] = 0xd8;
  assert.equal(isPicture(png, "image/png"), true);
  assert.equal(isPicture(jpeg, "image/jpeg"), true);
  assert.equal(isPicture(png, "image/jpeg"), false, "a PNG sent as a JPEG");
  assert.equal(isPicture(jpeg, "image/png"), false, "a JPEG sent as a PNG");
  assert.equal(isPicture(png.subarray(0, 99), "image/png"), false, "too short");
  assert.equal(isPicture(Buffer.alloc(120), "image/jpeg"), false, "zeros");
});
