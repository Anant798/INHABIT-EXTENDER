// Pure rules for showing the catalogue on the phone (names, model numbers and colours come from the server's
// catalogue, control-server/src/catalogue/catalogue.json). Fittings are rows that open a 3D view; tiles, lighting
// and the shower frame are chips.
import type { Catalogue, CatalogueOption, Choices } from "../../core/messages";

export interface Fitting {
  key: "tap" | "washbasin" | "commode" | "showerhead";
  label: string;
  /** The category holding its finish. */
  finish: "tapfinish" | "washbasinfinish" | "commodefinish" | "showerheadfinish";
  /** The category holding the colour of a separate lid, for the models that have one (hasLid). */
  lid?: "commodelidfinish";
}

export const FITTINGS: readonly Fitting[] = [
  { key: "tap", label: "Tap", finish: "tapfinish" },
  { key: "washbasin", label: "Washbasin", finish: "washbasinfinish" },
  { key: "commode", label: "Commode", finish: "commodefinish", lid: "commodelidfinish" },
  { key: "showerhead", label: "Shower head", finish: "showerheadfinish" },
];

export const CHIP_SECTIONS: ReadonlyArray<{ key: keyof Catalogue; label: string }> = [
  { key: "walltile", label: "Wall tiles" },
  { key: "lighting", label: "Lighting" },
  { key: "screenfinish", label: "Shower screen frame" },
];

/** "Tap 2": the item and its place in the catalogue (what voice understands as "tap 2"). */
export function numbered(catalogue: Catalogue, f: Fitting, opt: CatalogueOption): string {
  return `${f.label} ${catalogue[f.key].indexOf(opt) + 1}`;
}

/** Whether this model's lid is coloured apart from its base (commodes D and E): the catalogue says so in its mount,
 *  "lid and base coloured apart". */
export function hasLid(f: Fitting, opt: CatalogueOption): boolean {
  return f.lid !== undefined && /lid/i.test(opt.mount ?? "");
}

/** The note over the commode card's lid colours, "Lid colour (commodes 4 and 5: the base takes the colour above)";
 *  null when no model has a lid of its own. */
export function lidNote(catalogue: Catalogue, f: Fitting): string | null {
  const numbers = catalogue[f.key].filter((o) => hasLid(f, o)).map((o) => catalogue[f.key].indexOf(o) + 1);
  if (numbers.length === 0) return null;
  const models =
    numbers.length === 1
      ? `${f.label.toLowerCase()} ${numbers[0]}`
      : `${f.label.toLowerCase()}s ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`;
  return `Lid colour (${models}: the base takes the colour above)`;
}

/** What's in the room: the chosen option, or the first (the scene's default) when nobody chose one yet. */
export function chosen(catalogue: Catalogue, choices: Choices, category: keyof Catalogue): string {
  return choices[category] ?? catalogue[category][0].value;
}

/** A chip's tooltip: the maker's name and code for finishes, otherwise its label or name. */
export function chipTitle(o: CatalogueOption): string {
  return o.code ? `Kohler ${o.label} (${o.code})` : o.label || o.name;
}

/** A chip's dot: the tile's picture for wall tiles, a lighting mood's exact light colour, otherwise the option's
 *  colour. */
export function dotBackground(category: keyof Catalogue, o: CatalogueOption): string | undefined {
  return category === "walltile" ? `url(/assets/tile-${o.value}.jpg) center / cover` : (o.hex ?? o.swatch);
}
