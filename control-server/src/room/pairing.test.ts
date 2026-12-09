import test from "node:test";
import assert from "node:assert/strict";
import { pairing } from "./pairing";

const nameOf = (category: string, value: string) => `${category} ${value}`;
const shown = (tap: string, washbasin: string) => ({ tap, washbasin });

test("pairing: the Vox basin (C) with a deck tap brings the wall tap of the same series", () => {
  assert.deepEqual(pairing({ category: "washbasin", value: "C" }, shown("A", "A"), nameOf), {
    change: { category: "tap", value: "B" },
    note: "The Vox basin needs a wall-mounted tap, so the tap is now the tap B too.",
  });
  assert.deepEqual(pairing({ category: "washbasin", value: "C" }, shown("C", "B"), nameOf)?.change, {
    category: "tap",
    value: "D",
  });
});

test("pairing: a deck tap while the Vox basin is shown brings the Veil Oval Vessel (A)", () => {
  assert.deepEqual(pairing({ category: "tap", value: "C" }, shown("D", "C"), nameOf), {
    change: { category: "washbasin", value: "A" },
    note: "The deck tap doesn't fit the Vox basin, so the washbasin is now the Veil Oval Vessel too.",
  });
});

test("pairing: everything else fits as it is", () => {
  assert.equal(pairing({ category: "washbasin", value: "C" }, shown("B", "A"), nameOf), null); // already a wall tap
  assert.equal(pairing({ category: "washbasin", value: "B" }, shown("A", "A"), nameOf), null); // the round basin fits deck taps
  assert.equal(pairing({ category: "tap", value: "B" }, shown("A", "C"), nameOf), null); // a wall tap with the Vox basin
  assert.equal(pairing({ category: "tap", value: "A" }, shown("B", "B"), nameOf), null);
  assert.equal(pairing({ category: "tapfinish", value: "Brass" }, shown("A", "C"), nameOf), null);
});
