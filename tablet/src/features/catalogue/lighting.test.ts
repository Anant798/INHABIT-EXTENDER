import { describe, expect, it } from "vitest";
import { catalogueFixture, lightingFixture } from "../../test/fakes";
import { dotBackground } from ".";
import { lumens, moodLine, moodSummary, scheduleNote } from "./lighting";

describe("lighting rules", () => {
  const cat = catalogueFixture();
  const schedule = lightingFixture();

  it("under a mood's chip: its colour and lux once the schedule is in, its colour alone before, else nothing", () => {
    expect(moodLine(cat.lighting[1], schedule)).toBe("#FFDDB8 · 209 lx");
    expect(moodLine(cat.lighting[1], null)).toBe("#FFDDB8");
    expect(moodLine({ value: "Party", name: "Party" }, schedule)).toBe("");
  });

  it("the table's heading and note; lumens with a thousands comma", () => {
    expect(lumens(4535)).toBe("4,535");
    expect(lumens(0)).toBe("0");
    expect(moodSummary("Daylight", schedule)).toBe("Daylight: 4,033 lm in all, about 271 lux across the room");
    expect(moodSummary("Party", schedule)).toBeNull();
    expect(scheduleNote(schedule)).toBe(
      "Design values: 8 lm per scene unit; room lux = lumens x 0.5 / 7.43 m2 floor. A downlight dimmed to 0 lm is off.",
    );
  });

  it("a mood's dot is the light's own colour, over its swatch", () => {
    expect(dotBackground("lighting", cat.lighting[0])).toBe("#FFFCF8");
    expect(dotBackground("lighting", { value: "X", name: "X", swatch: "#123" })).toBe("#123");
  });
});
