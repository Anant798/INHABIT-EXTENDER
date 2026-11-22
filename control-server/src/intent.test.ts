import test from "node:test";
import assert from "node:assert/strict";
import { handle, Pending } from "./intent";

const none: Pending = null;

test("clear commands act immediately and confirm out loud", () => {
  const cases: Array<[string, string, string]> = [
    ["change the tap", "tap", "B"],
    ["show me commode b", "commode", "B"],
    ["switch the washbasin to option two", "washbasin", "B"],
    ["make the tiles grey", "walltile", "Grey"],
    ["I want beige walls", "walltile", "Beige"],
    ["warmer lights please", "lighting", "Warm"],
    ["make it brighter", "lighting", "Daylight"],
    ["grey", "walltile", "Grey"],
    ["show the other shower", "showerhead", "B"],
    ["Change the tab.", "tap", "B"], // Whisper mishearing of "tap"
  ];
  for (const [text, category, value] of cases) {
    const t = handle(text, none, {});
    assert.deepEqual(t.action, { type: "set", category, value }, text);
    assert.match(t.reply, /^Done\./, text);
    assert.equal(t.pending, null, text);
  }
});

test("'change' toggles from the current option", () => {
  assert.deepEqual(handle("change the tap", none, { tap: "B" }).action, { type: "set", category: "tap", value: "A" });
  assert.deepEqual(handle("other lighting", none, { lighting: "Warm" }).action, {
    type: "set",
    category: "lighting",
    value: "Daylight",
  });
});

test("asking for what is already shown says so and does nothing", () => {
  const t = handle("show tap b", none, { tap: "B" });
  assert.equal(t.action, undefined);
  assert.equal(t.reply, "The tap is already option B.");
});

test("value without an item asks which item, then the answer completes it", () => {
  const q = handle("show me option b", none, {});
  assert.equal(q.action, undefined);
  assert.match(q.reply, /^Which one should I change/);
  assert.equal(q.pending?.kind, "which");

  const a = handle("the commode", q.pending, {});
  assert.deepEqual(a.action, { type: "set", category: "commode", value: "B" });
  assert.equal(a.pending, null);
});

test("two items named asks which one", () => {
  const q = handle("change the tap or the shower", none, {});
  assert.equal(q.reply, "Did you mean the tap or the shower head?");
  const a = handle("the shower", q.pending, {});
  assert.deepEqual(a.action, { type: "set", category: "showerhead", value: "B" });
});

test("a misheard item asks for confirmation; yes applies, no cancels", () => {
  const q = handle("change the comode", none, {});
  assert.equal(q.action, undefined);
  assert.equal(q.reply, "Did you mean the commode?");
  assert.equal(q.pending?.kind, "confirm");

  const yes = handle("yes", q.pending, {});
  assert.deepEqual(yes.action, { type: "set", category: "commode", value: "B" });

  const no = handle("no", q.pending, {});
  assert.equal(no.action, undefined);
  assert.match(no.reply, /cancelled/);
  assert.equal(no.pending, null);
});

test("a misheard colour or mood asks instead of guessing", () => {
  // Real Whisper output for "Warmer lights please"; must not toggle to Daylight.
  const q = handle("Former lights, please.", none, { lighting: "Warm" });
  assert.equal(q.action, undefined);
  assert.equal(q.reply, "Did you mean warm lighting?");
  assert.deepEqual(handle("yes", q.pending, {}).action, { type: "set", category: "lighting", value: "Warm" });

  assert.equal(handle("make it baige", none, {}).reply, "Did you mean beige wall tiles?");
  // Plain "change the lights" still toggles.
  assert.deepEqual(handle("change the lights", none, { lighting: "Warm" }).action, {
    type: "set",
    category: "lighting",
    value: "Daylight",
  });
});

test("a colour on the wrong item offers the right one", () => {
  const q = handle("make the tap grey", none, {});
  assert.equal(q.action, undefined);
  assert.equal(q.reply, "The tap doesn't come in grey. Did you mean the wall tiles?");
  assert.deepEqual(handle("yes", q.pending, {}).action, { type: "set", category: "walltile", value: "Grey" });
});

test("'ok, change the commode' while a question is open is a new request, not a yes", () => {
  const q = handle("change the comode", none, {});
  const t = handle("ok change the washbasin", q.pending, {});
  assert.deepEqual(t.action, { type: "set", category: "washbasin", value: "B" });
});

test("undo, help, silence and nonsense", () => {
  assert.deepEqual(handle("undo that", none, {}).action, { type: "undo" });
  assert.deepEqual(handle("go back", none, {}).action, { type: "undo" });
  assert.match(handle("what can I say", none, {}).reply, /You can say/);
  assert.match(handle("", none, {}).reply, /didn't hear/);
  assert.match(handle("Yes.", none, {}).reply, /nothing to confirm/);
  const t = handle("what's the weather like", none, {});
  assert.equal(t.action, undefined);
  assert.match(t.reply, /didn't catch that/);
});

test("finishes: naming a piece with a finish or colour changes its finish, not its model", () => {
  const cases: Array<[string, string, string]> = [
    ["make the tap brass", "tapfinish", "Brass"],
    ["chrome shower please", "showerheadfinish", "Chrome"],
    ["gold tap", "tapfinish", "Brass"],
    ["black basin", "washbasinfinish", "Black"],
    ["biscuit commode", "commodefinish", "Biscuit"],
    ["change the tap finish", "tapfinish", "Chrome"], // steps from the default matte black
  ];
  for (const [text, category, value] of cases) {
    assert.deepEqual(handle(text, none, {}).action, { type: "set", category, value }, text);
  }
  assert.equal(handle("brass tap", none, {}).reply, "Done. The tap finish is now brushed brass.");
  // Plain "change the tap" still swaps the model; "white lights" is still daylight.
  assert.deepEqual(handle("change the tap", none, {}).action, { type: "set", category: "tap", value: "B" });
  assert.deepEqual(handle("white lights", none, {}).action, { type: "set", category: "lighting", value: "Daylight" });
  // Finishes step through the whole range and wrap.
  assert.deepEqual(handle("change the tap colour", none, { tapfinish: "Bronze" }).action, {
    type: "set",
    category: "tapfinish",
    value: "Black",
  });
});

test("a finish shared by several pieces asks which, and naming the piece answers it", () => {
  const q = handle("make it black", none, {});
  assert.equal(q.action, undefined);
  assert.match(q.reply, /^Did you mean the tap finish, .* or the washbasin colour\?$/);
  const a = handle("the commode", q.pending, {});
  assert.deepEqual(a.action, { type: "set", category: "commodefinish", value: "Black" });
});

test("a finish the piece doesn't come in says so", () => {
  const t = handle("make the basin bronze", none, {});
  assert.equal(t.action, undefined);
  assert.match(t.reply, /doesn't come in bronze/);
});
