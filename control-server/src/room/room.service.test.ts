import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, MOCKUPS, OPTIONS, optionName, type Category } from "../catalogue";
import { readSchemas } from "../core/validate";
import { RoomSession, MAX_HISTORY } from "./room.service";

const newSession = (maxHistory = MAX_HISTORY) => new RoomSession({ options: OPTIONS, name: optionName }, maxHistory);

test("RoomSession: starts with nothing chosen; set records the choice and returns its set message", () => {
  const s = newSession();
  assert.deepEqual(s.choices(), {});
  assert.deepEqual(s.set({ category: "lighting", value: "Warm" }), {
    messages: [{ type: "set", category: "lighting", value: "Warm" }],
    note: null,
  });
  assert.deepEqual(s.choices(), { lighting: "Warm" });
});

test("RoomSession: choices() is a copy", () => {
  const s = newSession();
  s.set({ category: "tap", value: "B" });
  const c = s.choices();
  c.tap = "D";
  assert.deepEqual(s.choices(), { tap: "B" });
});

test("RoomSession: refuses a value the item doesn't have", () => {
  const s = newSession();
  assert.equal(s.isOption("tap", "Z"), false);
  assert.equal(s.isOption("tapfinish", "Brass"), true);
  assert.throws(() => s.set({ category: "tap", value: "Z" }), RangeError);
  assert.deepEqual(s.choices(), {});
});

test("RoomSession: the pairing change goes in the same undo step, and undo reverts both to their defaults", () => {
  const s = newSession();
  const { messages, note } = s.set({ category: "washbasin", value: "C" }); // tap shows A, a deck tap
  assert.deepEqual(messages, [
    { type: "set", category: "washbasin", value: "C" },
    { type: "set", category: "tap", value: "B" },
  ]);
  assert.match(note ?? "", /^The Vox basin needs a wall-mounted tap, so the tap is now the .+ too\.$/);
  assert.deepEqual(s.undo(), {
    messages: [
      { type: "set", category: "washbasin", value: OPTIONS.washbasin[0] },
      { type: "set", category: "tap", value: OPTIONS.tap[0] },
    ],
    undone: { category: "washbasin", previous: undefined },
  });
  assert.deepEqual(s.choices(), {});
  assert.equal(s.undo(), null);
});

test("RoomSession: undo goes back one choice at a time, naming what it put back", () => {
  const s = newSession();
  s.set({ category: "lighting", value: "Warm" });
  s.set({ category: "lighting", value: "Daylight" });
  assert.deepEqual(s.undo(), {
    messages: [{ type: "set", category: "lighting", value: "Warm" }],
    undone: { category: "lighting", previous: "Warm" },
  });
  assert.deepEqual(s.choices(), { lighting: "Warm" });
});

test("RoomSession: the history keeps only the last maxHistory steps", () => {
  const s = newSession(3);
  for (const value of ["Warm", "Daylight", "Warm", "Daylight", "Warm"]) s.set({ category: "lighting", value });
  for (let i = 0; i < 3; i++) assert.ok(s.undo());
  assert.equal(s.undo(), null);
  // Back to before the third step; the two oldest steps are gone, so it can't go further back.
  assert.deepEqual(s.choices(), { lighting: "Daylight" });
  assert.equal(MAX_HISTORY, 100);
});

test("RoomSession: end() forgets every choice and the history, and sets every item to its first option", () => {
  const s = newSession();
  s.set({ category: "tap", value: "B" });
  s.set({ category: "tapfinish", value: "Brass" });
  assert.deepEqual(
    s.end(),
    CATEGORIES.map((c) => ({ type: "set", category: c, value: OPTIONS[c][0] })),
  );
  assert.deepEqual(s.choices(), {});
  assert.equal(s.undo(), null);
});

test("room schemas: set and choices list exactly the catalogue's items", () => {
  const schemas = new Map(readSchemas());
  const set = schemas.get("room/set.schema.json") as { properties: { category: { enum: string[] } } };
  const choices = schemas.get("room/choices.schema.json") as { properties: Record<string, unknown> };
  assert.deepEqual(set.properties.category.enum, [...CATEGORIES]);
  assert.deepEqual(Object.keys(choices.properties), [...CATEGORIES]);
});

test("RoomSession: each mockup's sets, in its order, give exactly that design from the start and from each other one", () => {
  // The pairing rule moves a tap or basin on the way (Noir & Gold's Vox basin, then a deck tap): the design's own
  // later set must win.
  const apply = (s: RoomSession, choices: object) => {
    for (const [category, value] of Object.entries(choices) as [Category, string][]) s.set({ category, value });
  };
  for (const from of [null, ...MOCKUPS])
    for (const to of MOCKUPS) {
      const s = newSession();
      if (from) apply(s, from.choices);
      apply(s, to.choices);
      const shown = s.choices();
      for (const [category, value] of Object.entries(to.choices))
        assert.equal(shown[category as Category], value, `${from?.name ?? "start"} -> ${to.name}: ${category}`);
    }
});
