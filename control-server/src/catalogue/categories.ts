// Pure rules about the catalogue's items: which there are, in which order, what they're called, which are
// finishes. No I/O: the catalogue itself is loaded by catalogue.service.ts.
import type { Catalogue } from "../generated/catalogue/catalogue";

// The items are the catalogue schema's (schema/catalogue/catalogue.schema.json).
export type Category = keyof Catalogue;

// The items, in the order the voice replies list them. A test checks this is exactly the schema's list.
export const CATEGORIES = [
  "tap",
  "commode",
  "washbasin",
  "showerhead",
  "walltile",
  "lighting",
  "tapfinish",
  "showerheadfinish",
  "commodefinish",
  "commodelidfinish",
  "washbasinfinish",
  "screenfinish",
] as const satisfies readonly Category[];

// A piece's finish is its own item, named "<piece>finish"; everything else is an item with models or looks.
export const isFinish = (c: Category): boolean => c.endsWith("finish");

// Spoken names of the items.
export const NAMES: Record<Category, string> = {
  tap: "tap",
  commode: "commode",
  washbasin: "washbasin",
  showerhead: "shower head",
  walltile: "wall tiles",
  lighting: "lighting",
  tapfinish: "tap finish",
  showerheadfinish: "shower finish",
  commodefinish: "commode colour",
  commodelidfinish: "commode lid colour",
  washbasinfinish: "washbasin colour",
  screenfinish: "shower screen frame",
};

// The option values of each item, in catalogue order.
export function optionsOf(catalogue: Catalogue): Record<Category, string[]> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, catalogue[c].map((o) => o.value)])) as Record<Category, string[]>;
}

// What JSON Schema can't say: each value once per item. Returns a sentence per repeat, empty when none.
export function repeatedValues(catalogue: Catalogue): string[] {
  const problems: string[] = [];
  for (const c of CATEGORIES) {
    const seen = new Set<string>();
    for (const { value } of catalogue[c]) {
      if (seen.has(value)) problems.push(`${c} lists "${value}" twice`);
      seen.add(value);
    }
  }
  return problems;
}
