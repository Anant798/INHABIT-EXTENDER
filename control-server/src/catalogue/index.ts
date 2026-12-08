// The product catalogue: which items can be changed and their options, from catalogue.json (shared with the
// phone and TV pages through GET /catalogue). A new product or finish = an edit to the JSON only.
// The first option of each item is what the scene starts with.
import * as fs from "fs";
import * as path from "path";
import { validate } from "../core/validate";
import type { Catalogue, CatalogueOption } from "../generated/catalogue/catalogue";

export type { Catalogue, CatalogueOption };
// The items are the catalogue schema's (schema/catalogue/catalogue.schema.json).
export type Category = keyof Catalogue;

// The items, in the order the voice replies list them. A test checks this is exactly the schema's list.
export const CATEGORIES = [
  "tap", "commode", "washbasin", "showerhead", "walltile", "lighting",
  "tapfinish", "showerheadfinish", "commodefinish", "washbasinfinish", "screenfinish",
] as const satisfies readonly Category[];

// Read from the source folder, not compiled in, so the content can be updated without a rebuild.
// From control-server/dist/catalogue (compiled) or control-server/src/catalogue (ts-node).
export const CATALOGUE_FILE = path.join(__dirname, "..", "..", "src", "catalogue", "catalogue.json");

// Checks the file against its schema, then what the schema can't say (each value once per item), and returns the
// same object, so GET /catalogue serves the file as written.
export function parseCatalogue(raw: unknown): Catalogue {
  const catalogue = validate<Catalogue>("catalogue/catalogue.schema.json", raw, "catalogue.json");
  for (const c of CATEGORIES) {
    const seen = new Set<string>();
    for (const { value } of catalogue[c]) {
      if (seen.has(value)) throw new Error(`catalogue.json: ${c} lists "${value}" twice`);
      seen.add(value);
    }
  }
  return catalogue;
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
