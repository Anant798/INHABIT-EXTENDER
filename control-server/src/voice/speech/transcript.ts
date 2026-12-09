// What Whisper printed, made into the sentence the intent reads. Pure.

// Whisper marks silence and noise as "[BLANK_AUDIO]" or "(music)".
const MARKS = /\[[^\]]*\]|\([^)]*\)/g;
// What Whisper makes up from noise or silence ("Thank you." and the like); a real request is never only this.
const PHANTOM = /^(thank you|thanks|thanks for watching|thank you for watching|bye|you|so|uh|um|hmm|mm|\.+)[.!? ]*$/i;

/** The sentence heard, or "" for nothing: noise marks removed, spaces tidied, a phantom result dropped. */
export function cleanTranscript(raw: string): string {
  const clean = raw.replace(MARKS, "").replace(/\s+/g, " ").trim();
  return PHANTOM.test(clean) ? "" : clean;
}
