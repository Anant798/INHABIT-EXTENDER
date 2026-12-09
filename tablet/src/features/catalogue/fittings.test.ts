import { describe, expect, it } from "vitest";
import { catalogueFixture } from "../../test/fakes";
import { FITTINGS, chipTitle, chosen, dotBackground, numbered } from ".";

describe("catalogue rules", () => {
  const cat = catalogueFixture();

  it("numbers a fitting's models as voice says them; the chosen one, or the first", () => {
    expect(numbered(cat, FITTINGS[0], cat.tap[1])).toBe("Tap 2");
    expect(numbered(cat, FITTINGS[3], cat.showerhead[0])).toBe("Shower head 1");
    expect(chosen(cat, {}, "tap")).toBe("A");
    expect(chosen(cat, { tap: "C" }, "tap")).toBe("C");
  });

  it("chips: the maker's name and code, else the label or name; tiles show their picture", () => {
    expect(chipTitle(cat.tapfinish[1])).toBe("Kohler Vibrant Brass (2MB)");
    expect(chipTitle(cat.lighting[1])).toBe("Warm evening");
    expect(chipTitle(cat.walltile[0])).toBe("Grey stone");
    expect(dotBackground("walltile", cat.walltile[0])).toBe("url(/assets/tile-Grey.jpg) center / cover");
    expect(dotBackground("tapfinish", cat.tapfinish[0])).toBe("#ccc");
  });
});
