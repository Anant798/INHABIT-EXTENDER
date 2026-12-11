// The floor plan on the phone in Chrome: the full-screen sheet, a finger selecting a fitting and dragging its handle
// (the move reaches the stand-in Unreal), Undo and Reset; and the upload card, which changes the room's size.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../../fixtures/index.js";
import { centreOf, openPhone, touchDrag } from "../../fixtures/phone.js";

/** A point on screen where a finger lands on the plan item `key` itself (the camera's cone may cover part of it). */
async function pointOn(page: Page, key: string): Promise<{ x: number; y: number }> {
  const point = await page.evaluate((k) => {
    for (const el of document.querySelectorAll(`#planSheet svg [data-key="${k}"]`)) {
      const r = el.getBoundingClientRect();
      for (let fy = 0.1; fy < 1; fy += 0.1)
        for (let fx = 0.1; fx < 1; fx += 0.1) {
          const x = r.left + r.width * fx;
          const y = r.top + r.height * fy;
          const hit = document.elementFromPoint(x, y)?.closest("[data-key]");
          if (hit?.getAttribute("data-key") === k) return { x, y };
        }
    }
    return null;
  }, key);
  if (!point) throw new Error(`No point on the plan lands on ${key}`);
  return point;
}

async function openPlan(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Floor plan here" }).tap();
  const sheet = page.getByRole("dialog", { name: "2D floor plan" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Close" })).toBeFocused(); // drawn
  return sheet;
}

/** Selects `key` with a finger, then drags its handle by (dx, dy) px. */
async function dragItem(page: Page, sheet: Locator, key: string, dx: number, dy: number) {
  const p = await pointOn(page, key);
  await page.touchscreen.tap(p.x, p.y);
  const handle = sheet.getByRole("button", { name: "Hold and drag to move the selected item" });
  await expect(handle).toBeVisible();
  const from = await centreOf(handle);
  await touchDrag(page, from, { x: from.x + dx, y: from.y + dy });
}

test("a fitting dragged on the plan moves in the room; Undo and Reset put it back", async ({ page, unreal }) => {
  await openPhone(page);
  const sheet = await openPlan(page);
  await expect(sheet.locator("svg [data-key]").first()).toBeAttached();

  let from = unreal.mark();
  await dragItem(page, sheet, "commode", 40, 0);
  const moved = await unreal.waitFor(
    (m) => m.type === "layout" && typeof (m.layout as Record<string, unknown>).commode === "object",
    { from },
  );
  // The room is told where everything now stands, the commode included.
  await unreal.waitFor((m) => m.type === "moves", { from });
  await expect(sheet.getByRole("button", { name: "Layout changed · Reset" })).toBeVisible();

  from = unreal.mark();
  await sheet.getByRole("button", { name: "Undo" }).tap();
  await unreal.waitFor((m) => m.type === "layout" && Object.keys(m.layout as object).length === 0, { from });
  await expect(sheet.getByRole("button", { name: "Layout changed · Reset" })).toBeHidden();

  // Moved again, then Reset: everything back.
  from = unreal.mark();
  await dragItem(page, sheet, "commode", 40, 0);
  await unreal.waitFor((m) => m.type === "layout" && JSON.stringify(m.layout) === JSON.stringify(moved.layout), {
    from,
  });
  from = unreal.mark();
  await sheet.getByRole("button", { name: "Reset" }).first().tap();
  await unreal.waitFor((m) => m.type === "layout" && Object.keys(m.layout as object).length === 0, { from });

  await sheet.getByRole("button", { name: "Close" }).tap();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Floor plan here" })).toBeFocused();
});

test("a layout from another screen shows on the open plan", async ({ page, unreal }) => {
  await openPhone(page);
  const sheet = await openPlan(page);
  const before = await sheet.locator('svg [data-key="commode"]').first().boundingBox();
  unreal.send({ type: "layout", layout: { commode: { dx: -300, dy: 0, r: 0 } } });
  await expect(sheet.getByRole("button", { name: "Layout changed · Reset" })).toBeVisible();
  const after = await sheet.locator('svg [data-key="commode"]').first().boundingBox();
  expect(after?.x).not.toBe(before?.x);
});

test("Upload floor plan: the size read from the plan, a ceiling height, and the room is rebuilt", async ({
  page,
  unreal,
}) => {
  await openPhone(page);
  // The plan reader is XPLOR's model in Python (tools/setup.ps1), not in these tests: its answer is given here.
  await page.route("**/floorplan", (route) =>
    route.fulfill({
      json: {
        w: 2400,
        d: 2000,
        door: { wall: "S", at: 600, width: 800 },
        scale: "the 1:50 scale note",
        preview: "/assets/logo.svg",
      },
    }),
  );
  await page.getByRole("button", { name: "Upload floor plan" }).tap();
  const upload = page.getByRole("dialog", { name: "Upload a floor plan" });
  await expect(upload).toBeVisible();
  await upload.locator('input[type="file"]').setInputFiles({
    name: "room.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 a stand-in"),
  });
  const check = page.getByRole("dialog", { name: "Check the room" });
  await expect(check.getByLabel("Width, inside (mm)")).toHaveValue("2400");
  await expect(check.getByLabel("Depth, inside (mm)")).toHaveValue("2000");
  await expect(check).toContainText("Door: on the south (bottom) wall, its middle 600 mm from the west corner");

  // A height out of range is refused on the phone.
  await check.getByLabel("Ceiling height (mm)").fill("1000");
  await check.getByRole("button", { name: "Build this room" }).tap();
  await expect(check.getByRole("alert")).toHaveText("Ceiling height must be 2100–3600 mm.");

  await check.getByLabel("Ceiling height (mm)").fill("2700");
  await check.getByRole("button", { name: "Build this room" }).tap();
  await unreal.waitFor(
    (m) =>
      m.type === "room" &&
      JSON.stringify(m.room) === JSON.stringify({ w: 2400, d: 2000, h: 2700, door: { wall: "S", at: 600 } }),
  );
  await expect(check).toBeHidden();

  // The plan is drawn at the new size.
  const sheet = await openPlan(page);
  await expect(sheet.locator("aside")).toContainText("2400 × 2000 mm");
  await sheet.getByRole("button", { name: "Close" }).tap();

  // And back to the original room.
  const from = unreal.mark();
  await page.getByRole("button", { name: "Upload floor plan" }).tap();
  await upload.getByRole("button", { name: "Back to the original room" }).tap();
  await unreal.waitFor((m) => m.type === "room" && m.room === null, { from });
});

test("Upload floor plan: the server's refusal is shown and the room is told nothing", async ({ page, unreal }) => {
  await openPhone(page);
  // The real server, without the plan reader installed: it answers with an error the card shows.
  await page.getByRole("button", { name: "Upload floor plan" }).tap();
  const upload = page.getByRole("dialog", { name: "Upload a floor plan" });
  await upload.locator('input[type="file"]').setInputFiles({
    name: "room.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 a stand-in"),
  });
  await expect(upload.getByRole("alert")).not.toBeEmpty({ timeout: 15_000 });
  await upload.getByRole("button", { name: "Cancel" }).tap();
  await expect(upload).toBeHidden();
  expect(unreal.messages.filter((m) => m.type === "room")).toEqual([]);
});
