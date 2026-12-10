// Pure rules of the Mockups card: what a design's tap sends, and whether the room is that design now.
import type { Catalogue, ClientMessage, Mockup } from "../../core/messages";

/** One set message per item of the design, in the design's order (the server's pairing rule may move a tap or basin
 *  on the way; the design's own later set puts it right). */
export function mockupSets(mockup: Mockup): ClientMessage[] {
  return Object.entries(mockup.choices).map(([category, value]) => ({
    type: "set",
    category: category as keyof Catalogue,
    value: value as string,
  }));
}

/** Whether every item of the design is the one in the room; undefined while `selected` doesn't know yet (before the
 *  server's state). `selected` is the catalogue cards' own test, so a design with a wall tile is off while the Tile
 *  studio's tile is on. */
export function mockupOn(
  mockup: Mockup,
  selected: (category: keyof Catalogue, value: string) => boolean | undefined,
): boolean | undefined {
  let on = true;
  for (const [category, value] of Object.entries(mockup.choices)) {
    const s = selected(category as keyof Catalogue, value as string);
    if (s === undefined) return undefined;
    on &&= s;
  }
  return on;
}
