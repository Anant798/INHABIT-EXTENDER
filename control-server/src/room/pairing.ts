// The pairing rule (pure): the Vox rectangle basin (washbasin C) covers the counter where a deck tap (A Purist,
// C Vive) stands, so it needs a wall tap (B Purist, D Vive). Picking one brings the other to a model that fits,
// in the same series. Every other basin fits every tap (deck spouts clear the oval and round rims).
import type { Category } from "../catalogue";

export type Choice = { category: Category; value: string };

const WALL_OF: Record<string, string> = { A: "B", C: "D" }; // deck tap -> the wall tap of its series

// `shown`: the tap and washbasin the room shows now (chosen, or the first option). `nameOf` names an option for
// the note. Returns the second change and a sentence saying why, or null when the choice fits as it is.
export function pairing(
  choice: Choice,
  shown: { tap: string; washbasin: string },
  nameOf: (category: Category, value: string) => string,
): { change: Choice; note: string } | null {
  if (choice.category === "washbasin" && choice.value === "C" && WALL_OF[shown.tap]) {
    const wall = WALL_OF[shown.tap];
    return {
      change: { category: "tap", value: wall },
      note: `The Vox basin needs a wall-mounted tap, so the tap is now the ${nameOf("tap", wall)} too.`,
    };
  }
  if (choice.category === "tap" && WALL_OF[choice.value] && shown.washbasin === "C")
    return {
      change: { category: "washbasin", value: "A" },
      note: "The deck tap doesn't fit the Vox basin, so the washbasin is now the Veil Oval Vessel too.",
    };
  return null;
}
