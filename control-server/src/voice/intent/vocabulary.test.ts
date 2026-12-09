import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, OPTIONS, isFinish, type Category } from "../../catalogue";
import { CATEGORY_WORDS, FINISH_OF, ITEMS, OPTION_WORDS, VALUE_WORDS, hasPhrase, words } from "./vocabulary";

test("words: lower case, punctuation gone, 'wall mount' and 'wall tap' joined so they aren't the wall tiles", () => {
  assert.deepEqual(words("Change the TAB, please!"), ["change", "the", "tab", "please"]);
  assert.deepEqual(words("the wall-mounted tap"), ["the", "wallmount", "tap"]);
  assert.deepEqual(words("vive wall tap"), ["vive", "wallmount", "tap"]);
  assert.deepEqual(words("grey wall tiles"), ["grey", "wall", "tiles"]);
  assert.deepEqual(words("don't"), ["don't"]);
  assert.deepEqual(words("  ...  "), []);
});

test("hasPhrase: whole words and phrases only", () => {
  assert.equal(hasPhrase("make it warmer", ["warm"]), false);
  assert.equal(hasPhrase("make it warm please", ["warm"]), true);
  assert.equal(hasPhrase("black and gold tiles", ["black and gold"]), true);
  assert.equal(hasPhrase("goldfish", ["gold"]), false);
  assert.equal(hasPhrase("anything", []), false);
});

test("every colour or mood word names an option the catalogue has", () => {
  const all = new Set(CATEGORIES.flatMap((c) => OPTIONS[c]));
  for (const value of Object.keys(VALUE_WORDS)) assert.ok(all.has(value), value);
});

test("every model word names an option of its own item", () => {
  for (const [category, byValue] of Object.entries(OPTION_WORDS))
    for (const value of Object.keys(byValue!))
      assert.ok(OPTIONS[category as Category].includes(value), `${category} ${value}`);
});

test("finishes: each piece's finish is a finish; only items with models are 'option b' items", () => {
  for (const [piece, finish] of Object.entries(FINISH_OF)) {
    assert.equal(isFinish(piece as Category), false, piece);
    assert.equal(isFinish(finish!), true, finish);
  }
  assert.deepEqual(
    ITEMS,
    ["tap", "commode", "washbasin", "showerhead", "walltile", "lighting"].filter((c) =>
      CATEGORIES.includes(c as Category),
    ),
  );
  assert.deepEqual(Object.keys(CATEGORY_WORDS).sort(), [...CATEGORIES].sort());
});
