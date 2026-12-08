// The product catalogue: which items can be changed and their options, from catalogue.json (shared with the
// phone and TV pages through GET /catalogue). A new product or finish = an edit to the JSON only.
// The first option of each item is what the scene starts with.
import * as fs from "fs";
import * as path from "path";

// The items, in the order the voice replies list them. catalogue.json must have exactly these.
export const CATEGORIES = [
  "tap", "commode", "washbasin", "showerhead", "walltile", "lighting",
  "tapfinish", "showerheadfinish", "commodefinish", "washbasinfinish", "screenfinish",
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface CatalogueEntry {
  value: string;
  name: string;
  [field: string]: unknown;
}
export type Catalogue = Record<Category, CatalogueEntry[]>;

// Read from the source folder, not compiled in, so the content can be updated without a rebuild.
// From control-server/dist/catalogue (compiled) or control-server/src/catalogue (ts-node).
export const CATALOGUE_FILE = path.join(__dirname, "..", "..", "src", "catalogue", "catalogue.json");

// Checks the shape the server relies on and returns the same object, so GET /catalogue serves the file as written.
export function parseCatalogue(raw: unknown): Catalogue {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("catalogue: not an object");
  const keys = Object.keys(raw);
  const missing = CATEGORIES.filter((c) => !keys.includes(c));
  const extra = keys.filter((k) => !(CATEGORIES as readonly string[]).includes(k));
  if (missing.length || extra.length)
    throw new Error(`catalogue: categories don't match (missing: ${missing.join(", ") || "none"}; unknown: ${extra.join(", ") || "none"})`);
  for (const c of CATEGORIES) {
    const list = (raw as Record<string, unknown>)[c];
    if (!Array.isArray(list) || list.length === 0) throw new Error(`catalogue: ${c} needs at least one option`);
    const seen = new Set<string>();
    for (const o of list) {
      const { value, name } = (o ?? {}) as { value?: unknown; name?: unknown };
      if (typeof value !== "string" || !value || typeof name !== "string" || !name)
        throw new Error(`catalogue: every ${c} option needs a value and a name`);
      if (seen.has(value)) throw new Error(`catalogue: ${c} lists "${value}" twice`);
      seen.add(value);
    }
  }
  return raw as Catalogue;
}

export const CATALOGUE: Catalogue = parseCatalogue(JSON.parse(fs.readFileSync(CATALOGUE_FILE, "utf8")));

export function optionsOf(catalogue: Catalogue): Record<Category, string[]> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, catalogue[c].map((o) => o.value)])) as Record<Category, string[]>;
}

// The option values of each item, in catalogue order. Taps: deck A, C; wall B, D (the server's pairing rule).
export const OPTIONS: Record<Category, string[]> = optionsOf(CATALOGUE);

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
  washbasinfinish: "washbasin colour",
  screenfinish: "shower screen frame",
};

export function optionName(category: Category, value: string): string {
  return CATALOGUE[category]?.find((o) => o.value === value)?.name ?? value;
}

// The model's number as the phone shows it ("Tap 2 (Purist Wall-Mount Tap)"): its place in the catalogue.
export function modelNumber(category: Category, value: string): number {
  return OPTIONS[category].indexOf(value) + 1;
}
