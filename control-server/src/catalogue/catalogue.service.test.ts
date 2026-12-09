import test from "node:test";
import assert from "node:assert/strict";
import { CATALOGUE, OPTIONS, optionName, modelNumber, parseCatalogue } from "./catalogue.service";
import { CATEGORIES, optionsOf } from "./categories";

const METAL = ["Black", "Chrome", "Brass", "Bronze"];
const CERAMIC = ["White", "Biscuit", "Dune", "Black"];

test("catalogue: options from the JSON match the list the voice used to hard-code, in the same order", () => {
  assert.deepEqual(OPTIONS, {
    tap: ["A", "B", "C", "D"],
    commode: ["A", "B", "C", "D", "E"],
    washbasin: ["A", "B", "C"],
    showerhead: ["A", "B", "C"],
    walltile: ["Beige", "Grey", "Calacatta", "Emerald", "BlackGold"],
    lighting: ["Warm", "Daylight", "Evening", "Night"],
    tapfinish: METAL,
    showerheadfinish: METAL,
    commodefinish: CERAMIC,
    commodelidfinish: CERAMIC,
    washbasinfinish: CERAMIC,
    screenfinish: METAL,
  });
  assert.deepEqual(Object.keys(OPTIONS), [...CATEGORIES]); // the order voice replies list items in
});

test("catalogue: names and numbers", () => {
  assert.equal(optionName("tap", "B"), "Purist Wall-Mount Tap");
  assert.equal(optionName("walltile", "BlackGold"), "Black & Gold Mosaic");
  assert.equal(optionName("tap", "Z"), "Z"); // unknown: the value itself
  assert.equal(modelNumber("tap", "D"), 4);
  assert.equal(modelNumber("commode", "A"), 1);
});

test("catalogue: GET /catalogue's object is the file as written (keys in file order)", () => {
  assert.deepEqual(Object.keys(CATALOGUE).slice(-3), ["commodefinish", "washbasinfinish", "commodelidfinish"]);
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
  assert.throws(
    () => parseCatalogue({ ...good(), tap: [{ value: "A" }] }),
    /\/tap\/0 must have required property 'name'/,
  );
  assert.throws(
    () => parseCatalogue({ ...good(), tap: [{ value: "", name: "x" }] }),
    /\/tap\/0\/value must NOT have fewer than 1 characters/,
  );
  assert.throws(() => parseCatalogue({ ...good(), tap: [null] }), /\/tap\/0 must be object/);
  assert.throws(
    () =>
      parseCatalogue({
        ...good(),
        tap: [
          { value: "A", name: "x" },
          { value: "A", name: "y" },
        ],
      }),
    /catalogue\.json: tap lists "A" twice/,
  );
});

test("optionsOf: a new product in the JSON is a new option, nothing else to edit", () => {
  const more = JSON.parse(JSON.stringify(CATALOGUE));
  more.tap.push({ value: "E", name: "New Tap" });
  assert.deepEqual(optionsOf(parseCatalogue(more)).tap, ["A", "B", "C", "D", "E"]);
});
