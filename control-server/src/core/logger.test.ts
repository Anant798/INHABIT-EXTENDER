import test from "node:test";
import assert from "node:assert/strict";
import { createLogger, componentLogger, reportError } from "./logger";

function capture(level = "info") {
  const lines: Array<Record<string, unknown>> = [];
  const log = createLogger(level, { write: (s: string) => void lines.push(JSON.parse(s)) });
  return { log, lines };
}

test("logger: JSON lines with the app and the component", () => {
  const { log, lines } = capture();
  componentLogger("voice", log).info({ ms: 12 }, "Done");
  assert.equal(lines.length, 1);
  assert.equal(lines[0].app, "control-server");
  assert.equal(lines[0].component, "voice");
  assert.equal(lines[0].ms, 12);
  assert.equal(lines[0].msg, "Done");
  assert.equal(lines[0].level, 30);
});

test("logger: below the level is dropped; silent drops everything", () => {
  const warn = capture("warn");
  warn.log.info("hidden");
  warn.log.warn("shown");
  assert.deepEqual(
    warn.lines.map((l) => l.msg),
    ["shown"],
  );
  const silent = capture("silent");
  silent.log.error("hidden");
  assert.equal(silent.lines.length, 0);
});

test("reportError: logs at error level with the error's message and stack, and the extra fields", () => {
  const { log, lines } = capture();
  reportError(componentLogger("floorplan", log), new Error("disk full"), "Floor plan upload failed", { size: 3 });
  assert.equal(lines.length, 1);
  const [l] = lines;
  assert.equal(l.level, 50);
  assert.equal(l.component, "floorplan");
  assert.equal(l.msg, "Floor plan upload failed");
  assert.equal(l.size, 3);
  const err = l.err as { message: string; stack: string };
  assert.equal(err.message, "disk full");
  assert.match(err.stack, /disk full/);
});
