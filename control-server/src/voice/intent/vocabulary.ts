// The words people use for the room: items, finishes, colours and moods, models, yes / no / undo and the
// system's name, and how a sentence is cut into words. Data and two tiny helpers; no decisions here.
// Items, options and names come from the catalogue (catalogue/catalogue.json).
import { CATEGORIES, isFinish, type Category } from "../../catalogue";

// Each piece's finish is its own category, reached by naming the piece plus a finish word or
// colour ("brass tap", "change the basin colour"); "change the tap" still swaps the model.
export const FINISH_OF: Partial<Record<Category, Category>> = {
  tap: "tapfinish",
  showerhead: "showerheadfinish",
  commode: "commodefinish",
  washbasin: "washbasinfinish",
};
export const FINISH_WORDS = ["finish", "finishes", "colour", "color", "colours", "colors", "metal", "shade"];

export const CATEGORY_WORDS: Record<Category, string[]> = {
  tap: ["tap", "taps", "faucet", "faucets", "mixer", "tab"],
  commode: ["commode", "toilet", "wc", "closet", "loo"],
  washbasin: ["washbasin", "basin", "sink", "vanity"],
  showerhead: ["shower", "showerhead", "showers", "rainhead"],
  walltile: ["tile", "tiles", "wall", "walls", "tiling"],
  lighting: ["light", "lights", "lighting", "lamp", "lamps"],
  tapfinish: [],
  showerheadfinish: [],
  commodefinish: [],
  commodelidfinish: ["lid", "lids", "seat", "cover"], // the lid and seat of commodes D and E, apart from their base
  washbasinfinish: [],
  screenfinish: ["frame", "screen", "partition", "enclosure", "glass"],
};
// "tab" is how Whisper often hears "tap"; listed as exact on purpose.

// A word may name values of several items ("silver", "white", "black"); the item named decides.
export const VALUE_WORDS: Record<string, string[]> = {
  Grey: ["grey", "gray", "silver"],
  Beige: ["beige", "cream", "sand", "brown"],
  Warm: ["warm", "warmer", "cosy", "cozy", "yellow", "soft", "softer"],
  Daylight: ["daylight", "bright", "brighter", "cool", "cooler", "white", "day"],
  Evening: ["evening", "moody", "mood", "relax", "relaxing", "ambient", "spa", "dim", "dimmer"],
  Night: ["night", "nightlight", "night light", "dark", "darker", "darkest"],
  Black: ["black", "matte black", "matt black"],
  Chrome: ["chrome", "polished", "silver"],
  Brass: ["brass", "gold", "golden"],
  Bronze: ["bronze", "copper"],
  White: ["white"],
  Biscuit: ["biscuit", "ivory", "off white"],
  Dune: ["dune", "taupe"],
  // Tiles: listed after the finishes, so a bare "black"/"white"/"gold" still means a finish or the lights;
  // with "tiles"/"walls" named, these win.
  Calacatta: ["calacatta", "white marble", "white", "marble white"],
  Emerald: ["emerald", "green", "green marble"],
  BlackGold: ["black and gold", "black gold", "gold mosaic", "mosaic", "black", "gold"],
};

// Words for a model, so people can say what's written on the button ("the round basin").
export const OPTION_WORDS: Partial<Record<Category, Record<string, string[]>>> = {
  // The longest matching phrase wins, so "vive wall tap" is D, not B ("wallmount") or C ("vive").
  // Whisper hears Kohler's Vive as vibe/viv/veeve.
  tap: {
    A: ["deck", "deck tap", "tall tap", "purist deck", "purist tall"],
    B: ["wallmount", "wallmount tap", "purist wallmount"],
    C: ["vive", "vibe", "viv", "veeve", "vive tall", "vibe tall", "vive deck", "vibe deck"],
    D: ["vive wallmount", "vibe wallmount", "viv wallmount", "veeve wallmount"],
  },
  washbasin: {
    A: ["oval"],
    B: ["round", "circular", "vox round", "round vessel"],
    C: ["rectangular", "rectangle", "square", "vox"],
  },
  commode: {
    A: ["compact"],
    B: ["one piece", "onepiece", "1 piece", "floor", "floor standing", "floor mounted", "skirted", "with tank", "tank"],
    C: ["rimless", "brazn", "brazen"],
    D: ["two piece", "twopiece", "2 piece", "square", "close coupled"],
    E: ["round", "round front", "oval"],
  },
  showerhead: {
    A: ["single spray", "single function", "single"],
    B: ["combo", "hand shower", "handheld", "2 in 1", "two in one"],
    C: ["rain", "rainhead", "rain head", "rain shower", "overhead", "big shower", "ceiling"],
  },
};

// Saying the system's name always means "this is for you" ("Inhabit, brass tap").
// Whisper also writes it as "in habit" / "inhibit".
export const WAKE = ["inhabit", "in habit", "inhibit", "enhabit"];

// The numbered models, as the phone shows them ("Tap 2 (Purist Wall-Mount Tap)"): the number is the catalogue order.
export const NUMBERED = "taps?|commodes?|toilets?|wc|washbasins?|basins?|sinks?|shower ?heads?|showers?|heads?";

export const YES = ["yes", "yeah", "yep", "yup", "sure", "correct", "right", "ok", "okay", "go ahead", "do it"];
export const NO = ["no", "nope", "cancel", "wrong", "never mind", "nevermind", "don't", "dont"];
export const UNDO = ["undo", "go back", "revert", "change it back", "put it back", "previous one"];
export const HELP_WORDS = ["help", "what can i say", "what can you do"];

export const ALL: Category[] = [...CATEGORIES];
// What "option b" can mean: the items with models, not the finishes.
export const ITEMS = ALL.filter((c) => !isFinish(c));

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\bwall ?mount(ed)?\b|\bwall tap\b/g, (m) => (m === "wall tap" ? "wallmount tap" : "wallmount")) // not "wall tiles"
    .split(/\s+/)
    .filter(Boolean);
}

export function hasPhrase(norm: string, phrases: string[]): boolean {
  return phrases.some((p) => new RegExp(`(^| )${p}( |$)`).test(norm));
}
