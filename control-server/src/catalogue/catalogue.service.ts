// The product catalogue: which items can be changed and their options, from catalogue.json (shared with the
// phone and TV pages through GET /catalogue). A new product or finish = an edit to the JSON only.
// The first option of each item is what the scene starts with. Loaded once at start-up; a bad file stops it.
import * as fs from "fs";
import * as path from "path";
import { validate } from "../core/validate";
import type { Catalogue } from "../generated/catalogue/catalogue";
import type { Mockups } from "../generated/catalogue/mockups";
import { optionsOf, repeatedValues, type Category } from "./categories";
import { unknownChoices } from "./mockups";

// Read from the source folder, not compiled in, so the content can be updated without a rebuild.
// From control-server/dist/catalogue (compiled) or control-server/src/catalogue (ts-node).
export const CATALOGUE_FILE = path.join(__dirname, "..", "..", "src", "catalogue", "catalogue.json");

// Checks the file against its schema and the rules the schema can't say, and returns the same object, so
// GET /catalogue serves the file as written.
export function parseCatalogue(raw: unknown): Catalogue {
  const catalogue = validate<Catalogue>("catalogue/catalogue.schema.json", raw, "catalogue.json");
  const repeats = repeatedValues(catalogue);
  if (repeats.length) throw new Error(`catalogue.json: ${repeats.join("; ")}`);
  return catalogue;
}

export const CATALOGUE: Catalogue = parseCatalogue(JSON.parse(fs.readFileSync(CATALOGUE_FILE, "utf8")));

// The ready-made designs the phone's Mockups card applies (GET /mockups), next to catalogue.json. The renders of
// each are in docs/mockups/.
export const MOCKUPS_FILE = path.join(path.dirname(CATALOGUE_FILE), "mockups.json");

// Checks the file against its schema and that every choice is an option of `catalogue`; returns the same object.
export function parseMockups(raw: unknown, catalogue: Catalogue): Mockups {
  const mockups = validate<Mockups>("catalogue/mockups.schema.json", raw, "mockups.json");
  const unknown = unknownChoices(mockups, catalogue);
  if (unknown.length) throw new Error(`mockups.json: ${unknown.join("; ")}`);
  return mockups;
}

export const MOCKUPS: Mockups = parseMockups(JSON.parse(fs.readFileSync(MOCKUPS_FILE, "utf8")), CATALOGUE);

// The option values of each item, in catalogue order. Taps: deck A, C; wall B, D (the server's pairing rule).
export const OPTIONS: Record<Category, string[]> = optionsOf(CATALOGUE);

export function optionName(category: Category, value: string): string {
  return CATALOGUE[category]?.find((o) => o.value === value)?.name ?? value;
}

// The model's number as the phone shows it ("Tap 2 (Purist Wall-Mount Tap)"): its place in the catalogue.
export function modelNumber(category: Category, value: string): number {
  return OPTIONS[category].indexOf(value) + 1;
}
