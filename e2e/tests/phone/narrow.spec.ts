// The phone page on a narrow phone (360 px wide, the narrowest common Android width): nothing sticks out of the screen
// or is cut off, the lighting table's five columns included, and the 3D viewer and floor plan still fit.
import type { Page } from "@playwright/test";
import { expect, test } from "../../fixtures/index.js";
import { card, openPhone } from "../../fixtures/phone.js";

const WIDTH = 360;
test.use({ viewport: { width: WIDTH, height: 780 } });

/** Every visible element under `root` that reaches past the screen's sides, or whose content is wider than its box
 *  where the box clips it, described for the failure message. Not counted: a box meant to shorten its text
 *  (text-overflow: ellipsis, the microphone's button) and a visually hidden input (1 px, the Tile studio's file
 *  input under its label). */
async function cutOff(page: Page, root: string): Promise<string[]> {
  return page.evaluate(
    ({ root, width }) => {
      const out: string[] = [];
      const describe = (el: Element) =>
        `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.className && typeof el.className === "string" ? `.${el.className.trim().replace(/\s+/g, ".")}` : ""} "${(el.textContent ?? "").trim().slice(0, 40)}"`;
      for (const top of document.querySelectorAll(root))
        for (const el of [top, ...top.querySelectorAll("*")]) {
          const r = el.getBoundingClientRect();
          if (r.width <= 1 || r.height <= 1) continue; // hidden, or visually hidden
          const style = getComputedStyle(el);
          if (style.visibility === "hidden") continue;
          if (r.left < -0.5 || r.right > width + 0.5)
            out.push(`${describe(el)} spans ${Math.round(r.left)}–${Math.round(r.right)} px`);
          const clips = ["hidden", "clip"].includes(style.overflowX) && style.textOverflow !== "ellipsis";
          if (clips && el.scrollWidth > el.clientWidth + 1)
            out.push(`${describe(el)} is cut: ${el.scrollWidth} px of content in ${el.clientWidth} px`);
        }
      return out;
    },
    { root, width: WIDTH },
  );
}

test("360 px wide: every card fits, the lighting table's five columns included", async ({ page }) => {
  await openPhone(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);
  expect(await cutOff(page, "header, #voice, #panels, footer")).toEqual([]);

  const table = card(page, "Lighting").locator(".sched table");
  await expect(table.locator("th")).toHaveCount(5);
  const box = await table.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= WIDTH).toBe(true);
  for (const th of await table.locator("th").all()) {
    const b = await th.boundingBox();
    expect(b && b.x + b.width <= WIDTH, `${await th.textContent()} fits`).toBe(true);
  }
});

test("360 px wide: the 3D viewer and the floor plan's bar fit", async ({ page }) => {
  await openPhone(page);
  await page.getByRole("button", { name: /^Commode 4 \(/ }).tap();
  await expect(page.getByRole("dialog", { name: /^Commode 4 \(/ })).toBeVisible();
  expect(await cutOff(page, "#viewer .bar, #viewer .info, #viewer .chips, #viewer .actions")).toEqual([]);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();

  await page.getByRole("button", { name: "Floor plan here" }).tap();
  await expect(
    page.getByRole("dialog", { name: "2D floor plan" }).getByRole("button", { name: "Close" }),
  ).toBeFocused();
  expect(await cutOff(page, "#planSheet .bar")).toEqual([]);
});
