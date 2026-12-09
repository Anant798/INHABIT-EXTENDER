import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "./events";

type Sample = { changed: { n: number }; ended: Record<string, never> };

test("events: listeners get the payload, in the order they subscribed, only for their event", () => {
  const bus = createEventBus<Sample>();
  const seen: string[] = [];
  bus.on("changed", ({ n }) => seen.push(`first ${n}`));
  bus.on("ended", () => seen.push("ended"));
  bus.on("changed", ({ n }) => seen.push(`second ${n}`));
  bus.emit("changed", { n: 1 });
  bus.emit("changed", { n: 2 });
  assert.deepEqual(seen, ["first 1", "second 1", "first 2", "second 2"]);
  bus.emit("ended", {});
  assert.deepEqual(seen.slice(4), ["ended"]);
});

test("events: no listener is fine; a listener's error reaches the emitter", () => {
  const bus = createEventBus<Sample>();
  bus.emit("ended", {});
  bus.on("ended", () => {
    throw new Error("listener broke");
  });
  assert.throws(() => bus.emit("ended", {}), /listener broke/);
});
