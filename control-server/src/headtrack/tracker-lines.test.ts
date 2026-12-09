import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "../core/validate";
import { MAX_FRAME, encodeFrame, splitLines, trackerLine } from "./tracker-lines";

test("tracker lines: a frame is its length (4 bytes, big-endian) then the JPEG", () => {
  const out = encodeFrame(Buffer.from([1, 2, 3]));
  assert.deepEqual([...out], [0, 0, 0, 3, 1, 2, 3]);
  assert.equal(MAX_FRAME, 2_000_000);
});

test("tracker lines: whole lines go out, a partial one waits for the next chunk", () => {
  assert.deepEqual(splitLines("", '{"x":1}\n{"x"'), { lines: ['{"x":1}'], rest: '{"x"' });
  assert.deepEqual(splitLines('{"x"', ":2}\n"), { lines: ['{"x":2}'], rest: "" });
  assert.deepEqual(splitLines("", "no end"), { lines: [], rest: "no end" });
});

test("tracker lines: a position or a lost face is a head message; an error turns tracking off", () => {
  const head = trackerLine('{"x": 1.5, "y": -0.2, "z": 0}');
  assert.deepEqual(head, { message: { type: "head", x: 1.5, y: -0.2, z: 0 } });
  validate("headtrack/head.schema.json", head!.message, "a head message");
  const lost = trackerLine('{"lost": true}');
  assert.deepEqual(lost, { message: { type: "head", lost: true } });
  validate("headtrack/head.schema.json", lost!.message, "a lost message");
  const failed = trackerLine('{"error": "no camera model"}');
  assert.deepEqual(failed, {
    message: { type: "headtrack", on: false, error: "no camera model" },
    error: "no camera model",
  });
  validate("headtrack/headtrack.schema.json", failed!.message, "a headtrack message");
});

test("tracker lines: junk, a partial line and null are skipped", () => {
  assert.equal(trackerLine("ok"), null);
  assert.equal(trackerLine('{"x": 1'), null);
  assert.equal(trackerLine("null"), null);
});
