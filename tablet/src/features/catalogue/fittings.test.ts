import { describe, expect, it } from "vitest";
import { catalogueFixture } from "../../test/fakes";
import { FITTINGS, chipTitle, chosen, dotBackground, hasLid, numbered } from ".";
import { lidNote } from "./fittings";
import type { Catalogue } from "../../core/messages";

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

  it("a separate lid: only the models whose mount says so, only on a fitting with a lid item", () => {
    const catalogue = catalogueFixture();
    const commode = FITTINGS.find((f) => f.key === "commode")!;
    const tap = FITTINGS.find((f) => f.key === "tap")!;
    expect(catalogue.commode.map((o) => hasLid(commode, o))).toEqual([false, false, true]);
    expect(hasLid(tap, { ...catalogue.tap[0], mount: "lid and base coloured apart" })).toBe(false);
    expect(lidNote(catalogue, commode)).toBe("Lid colour (commode 3: the base takes the colour above)");
    const commodes = (list: Catalogue["commode"][number][]) => ({
      ...catalogue,
      commode: list as Catalogue["commode"],
    });
    const two = commodes([...catalogue.commode, { ...catalogue.commode[2], value: "D" }]);
    expect(lidNote(two, commode)).toBe("Lid colour (commodes 3 and 4: the base takes the colour above)");
    expect(lidNote(commodes(catalogue.commode.slice(0, 2)), commode)).toBeNull();
  });
});
