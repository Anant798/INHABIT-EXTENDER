import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { SCHEMA_DIR } from "../core/validate";
import type { Catalogue } from "../generated/catalogue/catalogue";
import { CATEGORIES, NAMES, isFinish, repeatedValues } from "./categories";

test("categories: CATEGORIES is exactly the schema's list of items", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, "catalogue", "catalogue.schema.json"), "utf8"));
  assert.deepEqual([...CATEGORIES].sort(), [...schema.required].sort());
  assert.deepEqual(Object.keys(schema.properties).sort(), [...schema.required].sort());
});

test("categories: finishes are the six *finish items; the rest have models or looks", () => {
  assert.deepEqual(CATEGORIES.filter(isFinish), [
    "tapfinish",
    "showerheadfinish",
    "commodefinish",
    "commodelidfinish",
    "washbasinfinish",
    "screenfinish",
  ]);
  assert.deepEqual(
    CATEGORIES.filter((c) => !isFinish(c)),
    ["tap", "commode", "washbasin", "showerhead", "walltile", "lighting"],
  );
});

test("categories: every item has a spoken name", () => {
  assert.equal(NAMES.showerhead, "shower head");
  assert.deepEqual(Object.keys(NAMES).sort(), [...CATEGORIES].sort());
});

test("repeatedValues: names each value listed twice in an item; none when every value is once", () => {
  const one = [{ value: "A", name: "a" }] as Catalogue["tap"];
  const base = Object.fromEntries(CATEGORIES.map((c) => [c, one])) as unknown as Catalogue;
  assert.deepEqual(repeatedValues(base), []); // the same value in two items is fine
  const twice = {
    ...base,
    lighting: [
      { value: "Warm", name: "x" },
      { value: "Warm", name: "y" },
    ],
  } as Catalogue;
  assert.deepEqual(repeatedValues(twice), ['lighting lists "Warm" twice']);
});
