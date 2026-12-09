import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTranscript } from "./transcript";

test("noise marks go, spaces are tidied", () => {
  assert.equal(cleanTranscript(" [BLANK_AUDIO]\n"), "");
  assert.equal(cleanTranscript("(music)  show me\n the  brass tap "), "show me the brass tap");
});

test("what Whisper invents from silence is nothing heard", () => {
  for (const s of ["you", "You.", "Thank you.", "thanks!", "Thanks for watching!", "bye", "So.", "Um", "hmm?", "..."])
    assert.equal(cleanTranscript(s), "", s);
});

test("a real sentence that starts with those words stays", () => {
  assert.equal(cleanTranscript("Thank you, now the grey tiles."), "Thank you, now the grey tiles.");
  assert.equal(cleanTranscript("you can change the tap"), "you can change the tap");
  assert.equal(cleanTranscript("so show me the basin"), "so show me the basin");
});
