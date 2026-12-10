// The lighting schedule the phone shows (tablet/assets/lighting.json, written by the level build): it matches its
// schema and the catalogue's lighting moods, with the same colours.
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { validate } from "../core/validate";
import type { LightingSchedule } from "../generated/catalogue/lighting";
import { CATALOGUE, parseCatalogue } from "./catalogue.service";

const FILE = path.join(__dirname, "..", "..", "..", "tablet", "assets", "lighting.json");
const check = (data: unknown) => validate<LightingSchedule>("catalogue/lighting.schema.json", data, "lighting.json");

test("lighting.json: matches its schema, one mood per catalogue lighting option, with the catalogue's colour", () => {
  const schedule = check(JSON.parse(fs.readFileSync(FILE, "utf8")));
  assert.deepEqual(
    Object.keys(schedule.moods),
    CATALOGUE.lighting.map((o) => o.value),
    "run unreal/Scripts/build_level.py",
  );
  for (const o of CATALOGUE.lighting) assert.equal(o.hex, schedule.moods[o.value].hex, o.value);
  assert.match(schedule.note, /^Design values/);
});

test("lighting schema: refuses a schedule the phone couldn't show", () => {
  const good = () => JSON.parse(fs.readFileSync(FILE, "utf8")) as LightingSchedule;
  const lower = good();
  lower.moods.Warm.hex = "#ffe5c5";
  assert.throws(() => check(lower), /\/moods\/Warm\/hex must match pattern/);
  const noQty = good() as unknown as { moods: { Warm: { lights: Array<Record<string, unknown>> } } };
  delete noQty.moods.Warm.lights[0].qty;
  assert.throws(() => check(noQty), /\/moods\/Warm\/lights\/0 must have required property 'qty'/);
  assert.throws(() => check({ moods: {} }), /required property 'note'/);
});

test("catalogue: a lighting colour is upper-case sRGB hex", () => {
  const bad = JSON.parse(JSON.stringify(CATALOGUE)) as typeof CATALOGUE;
  bad.lighting[0].hex = "warm";
  assert.throws(() => parseCatalogue(bad), /\/lighting\/0\/hex must match pattern/);
});
