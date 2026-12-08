import test from "node:test";
import assert from "node:assert/strict";
import { CATALOGUE, CATEGORIES, OPTIONS, NAMES, isFinish, optionName, modelNumber, parseCatalogue, optionsOf } from ".";

const METAL = ["Black", "Chrome", "Brass", "Bronze"];
const CERAMIC = ["White", "Biscuit", "Dune", "Black"];

test("catalogue: options from the JSON match the list the voice used to hard-code, in the same order", () => {
  assert.deepEqual(OPTIONS, {
    tap: ["A", "B", "C", "D"],
    commode: ["A", "B", "C"],
    washbasin: ["A", "B", "C"],
    showerhead: ["A", "B", "C"],
    walltile: ["Beige", "Grey", "Calacatta", "Emerald", "BlackGold"],
    lighting: ["Warm", "Daylight", "Evening", "Night"],
    tapfinish: METAL,
    showerheadfinish: METAL,
    commodefinish: CERAMIC,
    washbasinfinish: CERAMIC,
    screenfinish: METAL,
  });
  assert.deepEqual(Object.keys(OPTIONS), [...CATEGORIES]); // the order voice replies list items in
});

test("catalogue: finishes are the five *finish items; the rest have models or looks", () => {
  assert.deepEqual(CATEGORIES.filter(isFinish), ["tapfinish", "showerheadfinish", "commodefinish", "washbasinfinish", "screenfinish"]);
  assert.deepEqual(CATEGORIES.filter((c) => !isFinish(c)), ["tap", "commode", "washbasin", "showerhead", "walltile", "lighting"]);
});

test("catalogue: names, numbers and spoken names", () => {
  assert.equal(optionName("tap", "B"), "Purist Wall-Mount Tap");
  assert.equal(optionName("walltile", "BlackGold"), "Black & Gold Mosaic");
  assert.equal(optionName("tap", "Z"), "Z"); // unknown: the value itself
  assert.equal(modelNumber("tap", "D"), 4);
  assert.equal(modelNumber("commode", "A"), 1);
  assert.equal(NAMES.showerhead, "shower head");
  assert.deepEqual(Object.keys(NAMES).sort(), [...CATEGORIES].sort());
});

test("catalogue: GET /catalogue's object is the file as written (keys in file order)", () => {
  assert.deepEqual(Object.keys(CATALOGUE).slice(-3), ["screenfinish", "commodefinish", "washbasinfinish"]);
});

test("parseCatalogue: refuses a catalogue the server can't use", () => {
  const good = () => JSON.parse(JSON.stringify(CATALOGUE)) as Record<string, unknown[]>;
  assert.doesNotThrow(() => parseCatalogue(good()));
  assert.throws(() => parseCatalogue([]), /not an object/);
  assert.throws(() => parseCatalogue(null), /not an object/);
  const missing = good();
  delete missing.lighting;
  assert.throws(() => parseCatalogue(missing), /missing: lighting/);
  assert.throws(() => parseCatalogue({ ...good(), mirror: [] }), /unknown: mirror/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [] }), /tap needs at least one option/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [{ value: "A" }] }), /needs a value and a name/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [null] }), /needs a value and a name/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [{ value: "A", name: "x" }, { value: "A", name: "y" }] }), /"A" twice/);
});

test("optionsOf: a new product in the JSON is a new option, nothing else to edit", () => {
  const more = JSON.parse(JSON.stringify(CATALOGUE));
  more.tap.push({ value: "E", name: "New Tap" });
  assert.deepEqual(optionsOf(parseCatalogue(more)).tap, ["A", "B", "C", "D", "E"]);
});
