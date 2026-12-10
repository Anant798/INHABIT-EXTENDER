import { describe, expect, it } from "vitest";
import type { Catalogue } from "../../core/messages";
import { mockupsFixture } from "../../test/fakes";
import { mockupOn, mockupSets } from "./mockups";

describe("mockups rules", () => {
  const [warm] = mockupsFixture();

  it("a design sends one set per item, in its own order", () => {
    expect(mockupSets(warm)).toEqual([
      { type: "set", category: "lighting", value: "Evening" },
      { type: "set", category: "tap", value: "B" },
      { type: "set", category: "tapfinish", value: "Brass" },
      { type: "set", category: "walltile", value: "Beige" },
    ]);
  });

  it("on when every item is the one in the room, off when any isn't, unknown before the state", () => {
    const room: Partial<Record<keyof Catalogue, string>> = {
      lighting: "Evening",
      tap: "B",
      tapfinish: "Brass",
      walltile: "Beige",
    };
    const selected = (c: keyof Catalogue, v: string) => room[c] === v;
    expect(mockupOn(warm, selected)).toBe(true);
    room.tapfinish = "Chrome";
    expect(mockupOn(warm, selected)).toBe(false);
    expect(mockupOn(warm, () => undefined)).toBeUndefined();
  });
});
