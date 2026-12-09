// The tracker's rules with a stand-in process: no Python, no sockets (owners are plain strings).
import test from "node:test";
import assert from "node:assert/strict";
import { createLogger } from "../core/logger";
import { HeadTracker } from "./headtrack.service";
import type { TrackerEvents } from "./tracker-process";

function setup() {
  const told: unknown[] = [];
  const warnings: Array<Record<string, unknown>> = [];
  const log = createLogger("warn", { write: (s: string) => void warnings.push(JSON.parse(s)) });
  const procs: Array<{ events: TrackerEvents; written: Buffer[]; killed: boolean; full: boolean }> = [];
  const launch = (events: TrackerEvents) => {
    const p = { events, written: [] as Buffer[], killed: false, full: false };
    procs.push(p);
    return {
      write: (d: Buffer) => {
        p.written.push(d);
        return !p.full;
      },
      kill: () => {
        p.killed = true;
      },
    };
  };
  const tracker = new HeadTracker<string>(launch, (m) => void told.push(m), log);
  return { tracker, told, warnings, procs };
}

test("headtrack service: on starts one tracker; another screen's on takes over the camera", () => {
  const { tracker, procs } = setup();
  assert.equal(tracker.isOn(), false);
  assert.deepEqual(tracker.turn(true, "tv"), { type: "headtrack", on: true });
  assert.deepEqual(tracker.turn(true, "phone"), { type: "headtrack", on: true });
  assert.equal(procs.length, 1);
  assert.equal(tracker.isOn(), true);
  tracker.frame("tv", Buffer.from("a"));
  tracker.frame("phone", Buffer.from("b"));
  assert.deepEqual(procs[0].written, [Buffer.from([0, 0, 0, 1, 98])]); // only the new owner's frame
});

test("headtrack service: frames are dropped while the tracker is busy, and when too big", () => {
  const { tracker, procs } = setup();
  tracker.turn(true, "tv");
  procs[0].full = true;
  tracker.frame("tv", Buffer.from("1")); // written; the pipe is now full
  tracker.frame("tv", Buffer.from("2")); // dropped
  procs[0].full = false;
  procs[0].events.drain();
  tracker.frame("tv", Buffer.from("3"));
  tracker.frame("tv", Buffer.alloc(2_000_001)); // over 2 MB: dropped
  assert.deepEqual(
    procs[0].written.map((b) => b.subarray(4).toString()),
    ["1", "3"],
  );
});

test("headtrack service: off stops the tracker, whose exit puts the head back and tells everyone", () => {
  const { tracker, told, procs } = setup();
  tracker.turn(true, "tv");
  assert.equal(tracker.turn(false), null); // nothing yet: the exit tells
  assert.equal(procs[0].killed, true);
  procs[0].events.exit();
  assert.deepEqual(told, [
    { type: "head", x: 0, y: 0, z: 0 },
    { type: "headtrack", on: false },
  ]);
  assert.equal(tracker.isOn(), false);
  tracker.frame("tv", Buffer.from("x")); // no tracker: dropped
  assert.equal(procs[0].written.length, 0);
});

test("headtrack service: off with nothing running answers off; an old tracker's late exit changes nothing", () => {
  const { tracker, told, procs } = setup();
  assert.deepEqual(tracker.turn(false), { type: "headtrack", on: false });
  tracker.turn(true, "tv");
  tracker.turn(false);
  procs[0].events.exit();
  tracker.turn(true, "tv"); // a new tracker
  procs[0].events.exit(); // the old one again: ignored
  assert.equal(tracker.isOn(), true);
  assert.equal(told.length, 2);
});

test("headtrack service: the owner leaving turns tracking off; another screen leaving doesn't", () => {
  const { tracker, procs } = setup();
  tracker.turn(true, "tv");
  assert.equal(tracker.left("phone"), null);
  assert.equal(procs[0].killed, false);
  assert.equal(tracker.left("tv"), null);
  assert.equal(procs[0].killed, true);
});

test("headtrack service: positions go to every screen; an error is logged and turns tracking off", () => {
  const { tracker, told, warnings, procs } = setup();
  tracker.turn(true, "tv");
  procs[0].events.line('{"x": 1, "y": 2, "z": 3}');
  procs[0].events.line("stray");
  procs[0].events.line('{"error": "camera model missing"}');
  assert.deepEqual(told, [
    { type: "head", x: 1, y: 2, z: 3 },
    { type: "headtrack", on: false, error: "camera model missing" },
  ]);
  assert.deepEqual(
    warnings.map((w) => w.msg),
    ["Head tracker reported an error"],
  );
  assert.equal(warnings[0].reason, "camera model missing");
});

test("headtrack service: a tracker that can't start counts as stopped, once, and can be tried again", () => {
  const { tracker, told, warnings, procs } = setup();
  assert.deepEqual(tracker.turn(true, "tv"), { type: "headtrack", on: true });
  procs[0].events.error(new Error("spawn ENOENT")); // Node gives no exit for this
  assert.equal(tracker.isOn(), false);
  assert.deepEqual(told, [
    { type: "head", x: 0, y: 0, z: 0 },
    { type: "headtrack", on: false },
  ]);
  assert.deepEqual(
    warnings.map((w) => w.msg),
    ["Can't start the head tracker"],
  );
  procs[0].events.exit(); // in case one comes after all: nothing more
  assert.equal(told.length, 2);
  tracker.turn(true, "tv");
  assert.equal(procs.length, 2); // a new try starts a new tracker
});
