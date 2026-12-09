// Turns one transcribed sentence into a command, a clarifying question, or a confirmation
// question. Deterministic phrase rules (no LLM), as agreed in the team's decision doc.
// Pure function: the caller keeps `pending` between turns and applies the returned action.
import { OPTIONS, NAMES, type Category } from "../../catalogue";
import { fuzzyCategories, findFuzzyValue } from "./fuzzy";
import {
  categoryForValue,
  describe,
  exactCategories,
  findValue,
  list,
  ownersOf,
  resolve,
  toFinish,
  valueIn,
  type State,
} from "./resolve";
import { FINISH_OF, HELP_WORDS, ITEMS, NO, UNDO, WAKE, YES, hasPhrase, words } from "./vocabulary";

export type Action = { type: "set"; category: Category; value: string } | { type: "undo" };

export type Pending =
  { kind: "confirm"; action: Action } | { kind: "which"; value: string | null; candidates: Category[] } | null;

export interface Turn {
  reply: string;
  action?: Action;
  pending: Pending;
}

export const HELP =
  "You can say things like: change the tap, brass tap, show commode B, black basin, grey tiles, warmer lights, or undo.";

function apply(category: Category, value: string | null, state: State): Turn {
  const r = resolve(category, value, state);
  if ("reply" in r) {
    const owner = categoryForValue(value);
    if (owner) {
      const action: Action = { type: "set", category: owner, value: value! };
      return { reply: `${r.reply} Did you mean the ${NAMES[owner]}?`, pending: { kind: "confirm", action } };
    }
    return { reply: r.reply, pending: null };
  }
  if ((state[category] ?? OPTIONS[category][0]) === r.value) {
    // nothing chosen yet = the default shown
    return { reply: describe(category, r.value).replace(" now ", " already "), pending: null };
  }
  return {
    reply: `Done. ${describe(category, r.value)}`,
    action: { type: "set", category, value: r.value },
    pending: null,
  };
}

export function handle(text: string, pending: Pending, state: State): Turn {
  const all = words(text);
  const ws = all.filter(
    (w, i) => !WAKE.includes(w) && !(w === "in" && all[i + 1] === "habit") && !(w === "habit" && all[i - 1] === "in"),
  );
  const norm = ws.join(" ");
  if (!norm && all.length) {
    return { reply: "Yes? What would you like to change?", pending: { kind: "which", value: null, candidates: ITEMS } };
  }
  if (!norm) return { reply: "Sorry, I didn't hear anything. Please try again.", pending };

  const named = exactCategories(ws);
  let exact = [...new Set(named.map((c) => toFinish(norm, c)))];
  // "shower screen": "shower" only says which screen.
  if (exact.includes("screenfinish")) exact = exact.filter((c) => c !== "showerhead" && c !== "showerheadfinish");
  const fuzzy = named.length ? [] : fuzzyCategories(ws); // close words count only when no item is named exactly
  const value = exact.length === 1 ? (valueIn(norm, exact[0]) ?? findValue(norm)) : findValue(norm);

  if (pending && hasPhrase(norm, NO) && exact.length === 0) {
    return { reply: "Okay, cancelled. What would you like to change?", pending: null };
  }
  // A bare "yes" confirms; "ok, change the commode" is a new request, not a yes.
  if (pending?.kind === "confirm" && hasPhrase(norm, YES) && exact.length === 0) {
    const a = pending.action;
    return a.type === "set"
      ? { reply: `Done. ${describe(a.category, a.value)}`, action: a, pending: null }
      : { reply: "", action: a, pending: null };
  }

  if (!pending && exact.length === 0 && !value && (hasPhrase(norm, YES) || hasPhrase(norm, NO))) {
    return { reply: "There's nothing to confirm right now. What would you like to change?", pending: null };
  }
  if (hasPhrase(norm, UNDO)) return { reply: "", action: { type: "undo" }, pending: null };
  if (hasPhrase(norm, HELP_WORDS)) return { reply: HELP, pending };

  // Answer to "which one?": the item named now plus the value remembered from before.
  if (pending?.kind === "which") {
    // "the tap" also answers "the tap finish or the shower finish?"
    const answer = exact
      .map((c) => (pending.candidates.includes(c) ? c : (FINISH_OF[c] ?? c)))
      .filter((c) => pending.candidates.includes(c));
    if (answer.length === 1) return apply(answer[0], value && value !== "toggle" ? value : pending.value, state);
    if (fuzzy.length === 1 && pending.candidates.includes(fuzzy[0]))
      return apply(fuzzy[0], value && value !== "toggle" ? value : pending.value, state);
  }

  let cats = exact;
  if (cats.length === 0) cats = ownersOf(value); // "make it grey" -> wall tiles; "black" -> ask which

  if (cats.length > 1) {
    // "grey wall and tiles" both mean wall tiles; a colour/mood picks its owner among several.
    const owner = categoryForValue(value);
    if (owner && cats.includes(owner)) cats = [owner];
  }

  // No clear value but a word close to one ("former lights"): confirm rather than toggle.
  if (value === null || value === "toggle") {
    const guess = findFuzzyValue(ws);
    const owner = categoryForValue(guess);
    if (guess && owner && (cats.length === 0 || (cats.length === 1 && cats[0] === owner))) {
      const action: Action = { type: "set", category: owner, value: guess };
      return { reply: `Did you mean ${guess.toLowerCase()} ${NAMES[owner]}?`, pending: { kind: "confirm", action } };
    }
  }

  if (cats.length === 1) return apply(cats[0], value, state);

  if (cats.length > 1) {
    return {
      reply: `Did you mean ${list(cats)}?`,
      pending: { kind: "which", value: value === "toggle" ? null : value, candidates: cats },
    };
  }

  if (fuzzy.length === 1) {
    const r = resolve(fuzzy[0], value, state);
    if ("value" in r) {
      const action: Action = { type: "set", category: fuzzy[0], value: r.value };
      return { reply: `Did you mean the ${NAMES[fuzzy[0]]}?`, pending: { kind: "confirm", action } };
    }
  }
  if (fuzzy.length > 1) {
    return { reply: `Did you mean ${list(fuzzy)}?`, pending: { kind: "which", value, candidates: fuzzy } };
  }

  if (value) {
    return {
      reply: `Which one should I change: ${list(ITEMS)}?`,
      pending: { kind: "which", value: value === "toggle" ? null : value, candidates: ITEMS },
    };
  }

  return { reply: `Sorry, I didn't catch that. ${HELP}`, pending: null };
}
