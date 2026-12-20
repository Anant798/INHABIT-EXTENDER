// Helpers for the phone page's tests: open it and wait until the room's state is in, find a card by its title, a
// finger's drag (Chrome's own touch input, so the page gets the pointer events a phone gives), and the catalogue.
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { expect } from "./index.js";

export type Option = { value: string; name: string; mount?: string };
export type Catalogue = Record<string, Option[]>;

/** Opens the phone page and waits for the link and the state: before it nothing is ticked (aria-pressed is unset). */
export async function openPhone(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("Connected");
  await expect(page.getByRole("button", { name: /^Tap 1 \(/ })).toHaveAttribute("aria-pressed", /^(true|false)$/);
}

/** A second phone on the same room: its own browser context (its own page, storage and socket), a Pixel 7 too. */
export async function anotherPhone(
  browser: Browser,
  baseURL: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL, reducedMotion: "reduce" });
  const page = await context.newPage();
  await openPhone(page);
  return { context, page };
}

/** The card whose heading is `title` (its own words, before the small note: "Tap", not "Tap studio"). */
export function card(page: Page, title: string): Locator {
  return page
    .locator("section.card")
    .filter({ has: page.locator(`xpath=./h2[normalize-space(text()[1])="${title}"]`) });
}

export async function fetchCatalogue(page: Page): Promise<Catalogue> {
  return (await (await page.request.get("/catalogue")).json()) as Catalogue;
}

type Point = { x: number; y: number };

/** A finger from `from` to `to` in `steps` moves, through Chrome's touch input (DevTools protocol). */
export async function touchDrag(page: Page, from: Point, to: Point, steps = 10): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let i = 1; i <= steps; i++) {
      const p = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

/** The centre of an element on screen. */
export async function centreOf(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element isn't on screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
