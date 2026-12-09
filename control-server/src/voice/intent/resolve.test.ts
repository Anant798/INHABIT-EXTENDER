import test from "node:test";
import assert from "node:assert/strict";
import {
  categoryForValue,
  describe,
  exactCategories,
  findValue,
  list,
  ownersOf,
  resolve,
  toFinish,
  valueIn,
} from "./resolve";

test("exactCategories: items named by an exact word, in catalogue order", () => {
  assert.deepEqual(exactCategories(["the", "loo", "and", "the", "tab"]), ["tap", "commode"]);
  assert.deepEqual(exactCategories(["comod"]), []);
});

test("findValue: colours and moods, letters and numbers, ordinals, a trailing letter, 'other'", () => {
  const cases: Array<[string, string | null]> = [
    ["make it grey", "Grey"],
    ["option two", "B"],
    ["tap 2", "B"],
    ["basin number 3", "C"],
    ["the fourth one", "D"],
    ["tap 5", "E"],
    ["the fifth one", "E"],
    ["commode 6", "F"], // past the last of any item: says so
    ["show me commode e", "E"],
    ["show me commode a", "A"],
    ["the original", "A"],
    ["show me something different", "toggle"],
    ["change the tap to vive", "toggle"], // "to" isn't a number
    ["the tap", null],
  ];
  for (const [norm, value] of cases) assert.equal(findValue(norm), value, norm);
});

test("valueIn: the item's own words first, the longest phrase wins", () => {
  assert.equal(valueIn("vive wallmount tap", "tap"), "D");
  assert.equal(valueIn("vive tap", "tap"), "C");
  assert.equal(valueIn("white lights", "lighting"), "Daylight");
  assert.equal(valueIn("white tiles", "walltile"), "Calacatta");
  assert.equal(valueIn("the round basin", "washbasin"), "B");
  assert.equal(valueIn("the tap", "tap"), null);
});

test("toFinish: a finish word or a finish's value moves the piece to its finish", () => {
  assert.equal(toFinish("brass tap", "tap"), "tapfinish");
  assert.equal(toFinish("change the basin colour", "washbasin"), "washbasinfinish");
  assert.equal(toFinish("change the tap", "tap"), "tap");
  assert.equal(toFinish("grey tiles", "walltile"), "walltile"); // no separate finish
});

test("resolve: toggle wraps, letters pick, too far or the wrong colour says so", () => {
  assert.deepEqual(resolve("tap", null, {}), { value: "B" });
  assert.deepEqual(resolve("tap", "toggle", { tap: "D" }), { value: "A" });
  assert.deepEqual(resolve("commode", "C", {}), { value: "C" });
  assert.deepEqual(resolve("commode", "E", {}), { value: "E" });
  assert.deepEqual(resolve("commode", "F", {}), { reply: "The commode only has five options." });
  assert.deepEqual(resolve("tap", "E", {}), { reply: "The tap only has four options." });
  assert.deepEqual(resolve("lighting", "Night", {}), { value: "Night" });
  assert.deepEqual(resolve("lighting", "Grey", {}), { reply: "The lighting doesn't come in grey." });
});

test("ownersOf and categoryForValue: which items a colour or mood belongs to", () => {
  assert.deepEqual(ownersOf("Grey"), ["walltile"]);
  assert.equal(categoryForValue("Grey"), "walltile");
  assert.equal(ownersOf("Black").length, 6); // five finishes and the commode lid
  assert.equal(categoryForValue("Black"), null);
  for (const v of [null, "A", "B", "C", "D", "E", "F", "toggle"]) assert.deepEqual(ownersOf(v), [], String(v));
});

test("list and describe: the sentences the replies are made of", () => {
  assert.equal(list(["tap"]), "the tap");
  assert.equal(list(["tap", "commode", "washbasin"]), "the tap, the commode or the washbasin");
  assert.match(describe("tap", "B"), /^The tap is now tap 2, the /);
  assert.match(describe("walltile", "Grey"), /^The wall tiles are now /);
  assert.match(describe("lighting", "Warm"), /^The lighting is now warm\./);
});
