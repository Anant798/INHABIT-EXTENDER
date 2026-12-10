// Pure rule about the ready-made designs (mockups.json): what JSON Schema can't say. No I/O: the file is loaded by
// catalogue.service.ts.
import type { Catalogue } from "../generated/catalogue/catalogue";
import type { Mockups } from "../generated/catalogue/mockups";
import type { Category } from "./categories";

// Each design's choices must be options of the catalogue, or a tap would send a set the room refuses. Returns a
// sentence per unknown option, empty when none.
export function unknownChoices(mockups: Mockups, catalogue: Catalogue): string[] {
  const problems: string[] = [];
  for (const { name, choices } of mockups) {
    for (const [category, value] of Object.entries(choices) as [Category, string][]) {
      if (!catalogue[category].some((o) => o.value === value))
        problems.push(`${name}: ${category} has no option "${value}"`);
    }
  }
  return problems;
}
