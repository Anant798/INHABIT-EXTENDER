// The ready-made designs (mockups.json): his four, valid against the catalogue; and the rule that checks it.
import test from "node:test";
import assert from "node:assert/strict";
import type { Mockups } from "../generated/catalogue/mockups";
import { CATALOGUE, MOCKUPS, parseMockups } from "./catalogue.service";
import { unknownChoices } from "./mockups";

const copy = (): Mockups => JSON.parse(JSON.stringify(MOCKUPS)) as Mockups;

test("mockups.json: the four designs of docs/mockups, in order, each setting the same eleven items", () => {
  assert.deepEqual(
    MOCKUPS.map((m) => m.name),
    ["Calacatta Ivory", "Noir & Gold", "Emerald Retreat", "Grey Spa"],
  );
  for (const m of MOCKUPS)
    assert.deepEqual(
      Object.keys(m.choices),
      [
        "lighting",
        "tapfinish",
        "tap",
        "washbasinfinish",
        "screenfinish",
        "commode",
        "showerheadfinish",
        "showerhead",
        "walltile",
        "washbasin",
        "commodefinish",
      ],
      m.name,
    );
  assert.deepEqual(MOCKUPS[1].choices, {
    lighting: "Warm",
    tapfinish: "Brass",
    tap: "D",
    washbasinfinish: "Black",
    screenfinish: "Brass",
    commode: "C",
    showerheadfinish: "Brass",
    showerhead: "B",
    walltile: "BlackGold",
    washbasin: "C",
    commodefinish: "Black",
  });
});

test("unknownChoices: names every option the catalogue doesn't have, none for the real file", () => {
  assert.deepEqual(unknownChoices(MOCKUPS, CATALOGUE), []);
  const bad = copy();
  bad[0].choices.tap = "Z";
  bad[3].choices.walltile = "Marble";
  assert.deepEqual(unknownChoices(bad, CATALOGUE), [
    'Calacatta Ivory: tap has no option "Z"',
    'Grey Spa: walltile has no option "Marble"',
  ]);
});

test("parseMockups: refuses a file the phone couldn't use, naming the problem", () => {
  assert.equal(parseMockups(MOCKUPS, CATALOGUE), MOCKUPS);
  const unknown = copy();
  unknown[2].choices.lighting = "Disco";
  assert.throws(
    () => parseMockups(unknown, CATALOGUE),
    /^Error: mockups.json: Emerald Retreat: lighting has no option "Disco"$/,
  );
  const notItem = copy() as unknown as { choices: Record<string, string> }[];
  notItem[0].choices.bathtub = "A";
  assert.throws(() => parseMockups(notItem, CATALOGUE), /\/0\/choices has unknown "bathtub"/);
  assert.throws(() => parseMockups([], CATALOGUE), /must NOT have fewer than 1 items/);
  assert.throws(
    () => parseMockups([{ name: "Empty", choices: {} }], CATALOGUE),
    /must NOT have fewer than 1 properties/,
  );
  assert.throws(() => parseMockups([{ choices: { tap: "A" } }], CATALOGUE), /required property 'name'/);
});
