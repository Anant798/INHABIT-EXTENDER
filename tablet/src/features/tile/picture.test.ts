import { describe, expect, it } from "vitest";
import { MAX_SIDE, fitWithin, startHeight } from ".";

describe("tile picture", () => {
  it("is sent at most 1024 px on its long side, the same shape, never made bigger", () => {
    expect(MAX_SIDE).toBe(1024);
    expect(fitWithin(4000, 3000)).toEqual({ width: 1024, height: 768 });
    expect(fitWithin(1000, 3000)).toEqual({ width: 341, height: 1024 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(5000, 1)).toEqual({ width: 1024, height: 1 }); // never 0
  });

  it("the tile height to start from: the picture's own shape at the tile's width, to 10 mm", () => {
    expect(startHeight(600, 4000, 2000)).toBe(300);
    expect(startHeight(600, 1000, 1000)).toBe(600);
    expect(startHeight(600, 3000, 1000)).toBe(200);
    expect(startHeight(250, 1024, 768)).toBe(190); // 187.5
  });
});
