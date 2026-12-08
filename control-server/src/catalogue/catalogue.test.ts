import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { SCHEMA_DIR } from "../core/validate";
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

test("parseCatalogue: refuses a catalogue the server can't use, naming the problem", () => {
  const good = () => JSON.parse(JSON.stringify(CATALOGUE)) as Record<string, unknown[]>;
  assert.doesNotThrow(() => parseCatalogue(good()));
  assert.throws(() => parseCatalogue([]), /catalogue\.json .*\(top\) must be object/);
  assert.throws(() => parseCatalogue(null), /\(top\) must be object/);
  const missing = good();
  delete missing.lighting;
  assert.throws(() => parseCatalogue(missing), /required property 'lighting'/);
  assert.throws(() => parseCatalogue({ ...good(), mirror: [] }), /unknown "mirror"/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [] }), /\/tap must NOT have fewer than 1 items/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [{ value: "A" }] }), /\/tap\/0 must have required property 'name'/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [{ value: "", name: "x" }] }), /\/tap\/0\/value must NOT have fewer than 1 characters/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [null] }), /\/tap\/0 must be object/);
  assert.throws(() => parseCatalogue({ ...good(), tap: [{ value: "A", name: "x" }, { value: "A", name: "y" }] }), /"A" twice/);
});

test("catalogue: CATEGORIES is exactly the schema's list of items", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, "catalogue", "catalogue.schema.json"), "utf8"));
  assert.deepEqual([...CATEGORIES].sort(), [...schema.required].sort());
  assert.deepEqual(Object.keys(schema.properties).sort(), [...schema.required].sort());
});

test("optionsOf: a new product in the JSON is a new option, nothing else to edit", () => {
  const more = JSON.parse(JSON.stringify(CATALOGUE));
  more.tap.push({ value: "E", name: "New Tap" });
  assert.deepEqual(optionsOf(parseCatalogue(more)).tap, ["A", "B", "C", "D", "E"]);
});
