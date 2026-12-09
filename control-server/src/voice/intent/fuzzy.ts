// Misheard words ("comod" for "commode", "former" for "warmer"): words close to a known one. A close word only
// ever leads to a question, never to a change.
import type { Category } from "../../catalogue";
import { ALL, CATEGORY_WORDS, VALUE_WORDS } from "./vocabulary";

export function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

// Close to a 5+ letter word -> ask, never act.
export function near(w: string, v: string): boolean {
  // Two edits only for long words or same-length swaps ("former"/"warmer"), so "show" != "shower".
  const max = v.length >= 7 || (v.length >= 6 && w.length === v.length) ? 2 : 1;
  return w.length >= 4 && v.length >= 5 && editDistance(w, v) <= max;
}

// The first colour or mood (in VALUE_WORDS order) one of the words is close to.
export function findFuzzyValue(ws: string[]): string | null {
  for (const [value, list] of Object.entries(VALUE_WORDS)) {
    if (ws.some((w) => list.some((v) => near(w, v)))) return value;
  }
  return null;
}

// The items one of the words is close to, in catalogue order.
export function fuzzyCategories(ws: string[]): Category[] {
  return ALL.filter((c) => ws.some((w) => CATEGORY_WORDS[c].some((v) => near(w, v))));
}
