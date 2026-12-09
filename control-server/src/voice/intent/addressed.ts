// Always-on mic: is this sentence for the system, or people talking to each other?
// Deterministic like the rest: act only on a request, never on chat. When unsure, ignore;
// "Inhabit, ..." always gets through.
import type { Pending } from "./handle";
import { ALL, CATEGORY_WORDS, NO, OPTION_WORDS, UNDO, VALUE_WORDS, WAKE, YES, hasPhrase, words } from "./vocabulary";

const REQUEST_START = [
  "show",
  "change",
  "switch",
  "swap",
  "make",
  "try",
  "put",
  "use",
  "give",
  "set",
  "turn",
  "go",
  "let's",
  "lets",
  "let me",
  "let us",
  "can you",
  "could you",
  "would you",
  "can i",
  "can we",
  "could i",
  "could we",
  "please",
  "i want",
  "i'd like",
  "i would like",
  "i'll take",
  "we want",
  "we'd like",
  "we would like",
  "next",
  "another",
];
const CHAT = [
  "i think",
  "you think",
  "do you like",
  "don't you",
  "dont you",
  "do you prefer",
  "i like",
  "i love",
  "i prefer",
  "i don't like",
  "i dont like",
  "i hate",
  "looks",
  "look nice",
  "look good",
  "was",
  "were",
  "yesterday",
  "at home",
  "my house",
  "our house",
  "my",
  "he",
  "she",
  "they",
  "them",
  "his",
  "her",
  "him",
];
const MAX_REQUEST_WORDS = 14;

// Does the sentence name an item, a colour or mood, or a model?
export function mentionsSomething(norm: string, ws: string[]): boolean {
  if (ALL.some((c) => ws.some((w) => CATEGORY_WORDS[c].includes(w)))) return true;
  if (Object.values(VALUE_WORDS).some((list) => hasPhrase(norm, list))) return true;
  return Object.values(OPTION_WORDS).some((byValue) => Object.values(byValue).some((list) => hasPhrase(norm, list)));
}

/** Is this sentence for the system? `engaged`: the system answered this phone a few seconds ago, so it is
 *  mid-conversation with it: any short sentence that names something in the catalogue counts, no "show me" opener
 *  needed. */
export function addressed(text: string, pending: Pending, engaged = false): boolean {
  const ws = words(text);
  const norm = ws.join(" ");
  if (!norm) return false;
  if (hasPhrase(norm, WAKE) || /(^| )in habit( |$)/.test(norm)) return true;
  const mentions = mentionsSomething(norm, ws);
  // The system just asked this tablet something: a short answer is for it.
  if (pending && ws.length <= 6 && (mentions || hasPhrase(norm, YES) || hasPhrase(norm, NO))) return true;
  if (ws.length <= 4 && hasPhrase(norm, UNDO)) return true;
  if (!mentions || ws.length > MAX_REQUEST_WORDS || hasPhrase(norm, CHAT)) return false;
  if (engaged && ws.length <= 8) return true; // "and the basin black", "brass instead"
  if (hasPhrase(ws.slice(0, 4).join(" "), REQUEST_START)) return true; // "okay, show me the brass tap"
  return ws.length <= 4; // bare "brass tap", "grey tiles please"
}
