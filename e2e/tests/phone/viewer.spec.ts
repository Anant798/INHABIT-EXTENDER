// A fitting in 3D on the phone, in Chrome's WebGL (software, no GPU needed): the model is drawn, its finish and lid
// colour reach the room, and "Put this in the room" brings it back after another screen changed it.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../../fixtures/index.js";
import { openPhone } from "../../fixtures/phone.js";

/** How many different colours a screenshot of `locator` has: an empty stage is one or two, a lit model hundreds.
 *  Decoded by the page's own canvas, so no image library is needed. */
async function coloursIn(page: Page, locator: Locator): Promise<number> {
  const png = (await locator.screenshot()).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return seen.size;
  }, png);
}

test("a commode with its own lid: drawn in 3D, its finish and lid colour reach the room", async ({ page, unreal }) => {
  await openPhone(page);
  await page.getByRole("button", { name: /^Commode 4 \(/ }).tap();
  await unreal.waitFor((m) => m.type === "set" && m.category === "commode" && m.value === "D");
  const viewer = page.getByRole("dialog", { name: /^Commode 4 \(/ });
  await expect(viewer).toBeVisible();
  const stage = viewer.getByRole("img", { name: /^The fitting in 3D/ });
  await expect(stage.locator("canvas")).toBeAttached({ timeout: 15_000 });
  await expect(stage).not.toHaveClass(/loading/, { timeout: 15_000 });
  await expect.poll(() => coloursIn(page, stage), { timeout: 15_000 }).toBeGreaterThan(50);

  await viewer.getByRole("group", { name: "Finish" }).getByRole("button", { name: "Black" }).tap();
  await unreal.waitFor((m) => m.type === "set" && m.category === "commodefinish" && m.value === "Black");
  await viewer.getByRole("group", { name: "Lid colour" }).getByRole("button", { name: "Dune" }).tap();
  await unreal.waitFor((m) => m.type === "set" && m.category === "commodelidfinish" && m.value === "Dune");
  await expect(viewer.getByRole("group", { name: "Lid colour" }).getByRole("button", { name: "Dune" })).toHaveClass(
    /selected/,
  );

  // It's in the room; another screen puts commode 1 in: the viewer offers to bring this one back.
  const use = viewer.getByRole("button", { name: /In the room|Put this in the room/ });
  await expect(use).toHaveText("✓ In the room");
  await expect(use).toBeDisabled();
  unreal.send({ type: "set", category: "commode", value: "A" });
  await expect(use).toHaveText("Put this in the room");
  const from = unreal.mark();
  await use.tap();
  await unreal.waitFor((m) => m.type === "set" && m.category === "commode" && m.value === "D", { from });
  await expect(use).toHaveText("✓ In the room");

  await viewer.getByRole("button", { name: "Close" }).tap();
  await expect(viewer).toBeHidden();
});

test("a model without a lid of its own has no lid colours in 3D", async ({ page }) => {
  await openPhone(page);
  await page.getByRole("button", { name: /^Commode 1 \(/ }).tap();
  const viewer = page.getByRole("dialog", { name: /^Commode 1 \(/ });
  await expect(viewer.getByRole("group", { name: "Finish" })).toBeVisible();
  await expect(viewer.getByRole("group", { name: "Lid colour" })).toHaveCount(0);
});
