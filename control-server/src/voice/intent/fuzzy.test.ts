import test from "node:test";
import assert from "node:assert/strict";
import { editDistance, findFuzzyValue, fuzzyCategories, near } from "./fuzzy";

test("editDistance counts inserts, deletes and swaps", () => {
  assert.equal(editDistance("", ""), 0);
  assert.equal(editDistance("tap", "tap"), 0);
  assert.equal(editDistance("comod", "commode"), 2);
  assert.equal(editDistance("former", "warmer"), 2);
  assert.equal(editDistance("", "abc"), 3);
  assert.equal(editDistance("abc", ""), 3);
});

test("near: one edit for short words, two for long words or same-length 6-letter words", () => {
  assert.equal(near("comod", "commode"), true); // 7 letters: two edits
  assert.equal(near("former", "warmer"), true); // same length, 6 letters: two edits
  assert.equal(near("formers", "warmer"), false); // 6 letters, different length: one edit
  assert.equal(near("show", "shower"), false);
  assert.equal(near("tile", "tiles"), true);
  assert.equal(near("tap", "taps"), false); // too short to guess from
  assert.equal(near("lamp", "lamps"), true);
  assert.equal(near("bras", "brass"), true);
  assert.equal(near("brs", "brass"), false); // the heard word needs 4 letters
  assert.equal(near("dim", "dimmer"), false);
});

test("findFuzzyValue: the first colour or mood a word is close to", () => {
  assert.equal(findFuzzyValue(["former", "lights"]), "Warm");
  assert.equal(findFuzzyValue(["evenin"]), "Evening");
  assert.equal(findFuzzyValue(["the", "tap"]), null);
});

test("fuzzyCategories: the items a word is close to, in catalogue order", () => {
  assert.deepEqual(fuzzyCategories(["comod"]), ["commode"]);
  assert.deepEqual(fuzzyCategories(["the", "thing"]), []);
});
