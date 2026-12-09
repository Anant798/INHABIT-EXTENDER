// What a sentence names: the items (exact words), the value ("B", a colour, a mood, "toggle"), and how a value
// turns into a concrete catalogue option for one item. Also the sentences that describe a choice.
import { OPTIONS, NAMES, optionName, modelNumber, type Category } from "../../catalogue";
import {
  ALL,
  CATEGORY_WORDS,
  FINISH_OF,
  FINISH_WORDS,
  ITEMS,
  NUMBERED,
  OPTION_WORDS,
  VALUE_WORDS,
  hasPhrase,
} from "./vocabulary";

export type State = Partial<Record<Category, string>>;

// The items named by an exact word, in catalogue order.
export function exactCategories(ws: string[]): Category[] {
  return ALL.filter((c) => ws.some((w) => CATEGORY_WORDS[c].includes(w)));
}

// Returns "A"/"B"/a colour or mood, "toggle" for "other/different/next", or null.
export function findValue(norm: string): string | null {
  for (const [value, list] of Object.entries(VALUE_WORDS)) {
    if (hasPhrase(norm, list)) return value;
  }
  // "option 2", "model two", and the models' own numbers as the catalogue shows them: "tap 2", "commode three",
  // "shower head 1", "basin number 3" (no "to"/"for": "change the tap to vive" isn't tap 2).
  const num = (n: string) =>
    new RegExp(`(^| )(option|model|version|number|design|no|${NUMBERED})( number)? (${n})( |$)`).test(norm);
  if (num("a|1|one") || hasPhrase(norm, ["first", "original"])) return "A";
  if (num("b|2|two") || hasPhrase(norm, ["second"])) return "B";
  if (num("c|3|three") || hasPhrase(norm, ["third"])) return "C";
  if (num("d|4|four") || hasPhrase(norm, ["fourth"])) return "D";
  if (num("5|five") || hasPhrase(norm, ["fifth"])) return "E";
  if (num("[6-9]|six|seven|eight|nine")) return "F"; // more than any item has: says so
  const tail = / (a|b|c|d|e)$/.exec(norm); // "tap b", "show me commode a", "basin c"
  if (tail) return tail[1].toUpperCase();
  if (hasPhrase(norm, ["other", "another", "different", "next", "change", "switch", "swap"])) return "toggle";
  return null;
}

// The value the sentence gives for one item: its own words first ("white" is Daylight for lights).
export function valueIn(norm: string, category: Category): string | null {
  const own = OPTION_WORDS[category];
  let best: string | null = null;
  let len = 0;
  for (const v of OPTIONS[category])
    for (const w of own?.[v] ?? []) if (w.length > len && hasPhrase(norm, [w])) [best, len] = [v, w.length];
  return best ?? OPTIONS[category].find((v) => VALUE_WORDS[v] && hasPhrase(norm, VALUE_WORDS[v])) ?? null;
}

// "brass tap" / "tap finish" -> the tap's finish; plain "tap" stays the tap.
export function toFinish(norm: string, category: Category): Category {
  const f = FINISH_OF[category];
  return f && (hasPhrase(norm, FINISH_WORDS) || valueIn(norm, f)) ? f : category;
}

// Resolve a value word against one category. Returns the concrete option or an error reply.
export function resolve(category: Category, value: string | null, state: State): { value: string } | { reply: string } {
  const opts = OPTIONS[category];
  const [first, second] = opts;
  if (value === null || value === "toggle") {
    // Next option, wrapping: two-option items flip, finishes step through the range.
    return { value: opts[(opts.indexOf(state[category] ?? first) + 1) % opts.length] };
  }
  if (value === "A") return { value: first };
  if (value === "B") return { value: second };
  const letter = "CDEF".indexOf(value) + 2; // option C, D, E, or past the last ("commode 6")
  if (letter >= 2 && value.length === 1)
    return opts[letter]
      ? { value: opts[letter] }
      : { reply: `The ${NAMES[category]} only has ${["", "", "two", "three", "four", "five"][opts.length]} options.` };
  if (OPTIONS[category].includes(value)) return { value };
  return { reply: `The ${NAMES[category]} doesn't come in ${value.toLowerCase()}.` };
}

// Items a colour or mood belongs to ("grey" -> wall tiles, "black" -> four finishes); A/B: none.
export function ownersOf(value: string | null): Category[] {
  if (
    !value ||
    value === "A" ||
    value === "B" ||
    value === "C" ||
    value === "D" ||
    value === "E" ||
    value === "F" ||
    value === "toggle"
  )
    return [];
  return ALL.filter((c) => OPTIONS[c].includes(value));
}

// The one item a colour or mood belongs to, or null when none or several do.
export function categoryForValue(value: string | null): Category | null {
  const owners = ownersOf(value);
  return owners.length === 1 ? owners[0] : null;
}

// "the tap", "the tap or the commode", "the tap, the commode or the basin".
export function list(cats: Category[]): string {
  const names = cats.map((c) => `the ${NAMES[c]}`);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

export function describe(category: Category, value: string): string {
  const name = optionName(category, value);
  if (category === "walltile") return `The wall tiles are now ${name.toLowerCase()}.`;
  if (category === "screenfinish") return `The shower screen frame is now ${name.toLowerCase()}.`;
  if (ITEMS.includes(category) && category !== "lighting")
    return `The ${NAMES[category]} is now ${NAMES[category]} ${modelNumber(category, value)}, the ${name}.`;
  return `The ${NAMES[category]} is now ${name.toLowerCase()}.`;
}
