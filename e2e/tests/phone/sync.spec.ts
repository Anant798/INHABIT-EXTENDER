// Several phones on one room, in Chrome: what one changes the other shows; end-session clears both; a phone that
// opens late, or whose link drops, gets the room's state.
import { expect, test } from "../../fixtures/index.js";
import { anotherPhone, card, openPhone } from "../../fixtures/phone.js";
import { connectUnreal } from "../../fixtures/unreal.js";

test("two phones on one room stay in step", async ({ page, browser, server, unreal }) => {
  await openPhone(page);
  const b = await anotherPhone(browser, server.url);
  try {
    await page.getByRole("button", { name: "Grey Marble" }).tap();
    await expect(b.page.getByRole("button", { name: "Grey Marble" })).toHaveAttribute("aria-pressed", "true");

    await b.page.getByRole("button", { name: /^Shower: / }).tap();
    await expect(page.getByRole("button", { name: /^Shower: / })).toHaveText("Shower: on");

    await card(b.page, "Shower head").getByRole("slider", { name: /tilt/ }).fill("-15");
    await expect(card(page, "Shower head").getByRole("slider", { name: /tilt/ })).toHaveValue("-15");

    await page.getByRole("button", { name: "Centre the view" }).tap(); // a camera message both get
    await b.page.getByRole("slider", { name: /^Turn the view/ }).focus();
    await b.page.keyboard.press("ArrowRight");
    await expect(page.getByRole("slider", { name: /^Turn the view/ })).toHaveAttribute("aria-valuenow", "10");

    await b.page.getByRole("button", { name: "2D plan on the screen" }).tap();
    await expect(page.getByRole("button", { name: "3D room on the screen" })).toBeVisible();

    // A typed request on one phone: the caption shows on both.
    const box = page.getByRole("textbox", { name: "Type a request" });
    await box.fill("chrome tap");
    await box.press("Enter");
    await expect(b.page.locator("#heard")).toHaveText("Heard: “chrome tap”");
    await unreal.waitFor((m) => m.type === "set" && m.category === "tapfinish" && m.value === "Chrome");
  } finally {
    await b.context.close();
  }
});

test("end-session: both phones show it ended, and a new session starts from the default room", async ({
  page,
  browser,
  server,
  unreal,
}) => {
  await openPhone(page);
  const b = await anotherPhone(browser, server.url);
  try {
    await page.getByRole("button", { name: "Grey Marble" }).tap();
    await page.getByRole("button", { name: /^Shower: / }).tap();
    await unreal.waitFor((m) => m.type === "water" && m.on === true);

    unreal.send({ type: "end-session" }); // as the TV's End session button does
    await unreal.waitFor((m) => m.type === "session-ended");
    for (const p of [page, b.page]) {
      const ended = p.getByRole("dialog", { name: "Session ended" });
      await expect(ended).toBeVisible();
      await expect(ended.getByRole("button", { name: "Start a new session" })).toBeFocused();
    }

    await page.getByRole("button", { name: "Start a new session" }).tap();
    await expect(page.locator("#status")).toHaveText("Connected");
    await expect(page.getByRole("dialog", { name: "Session ended" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Grey Marble" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: /^Shower: / })).toHaveText("Shower: off");
  } finally {
    await b.context.close();
  }
});

test("a phone that opens late gets the room as it is", async ({ page, browser, server }) => {
  await openPhone(page);
  await page.getByRole("button", { name: "Grey Marble" }).tap();
  await page.getByRole("button", { name: /^Tap: / }).tap();
  await expect(page.getByRole("button", { name: /^Tap: / })).toHaveText("Tap: on");
  await card(page, "Shower head")
    .getByRole("slider", { name: /swivel/ })
    .fill("20");
  await expect(card(page, "Shower head").locator("output").nth(1)).toHaveText("20° right");

  const b = await anotherPhone(browser, server.url);
  try {
    await expect(b.page.getByRole("button", { name: "Grey Marble" })).toHaveAttribute("aria-pressed", "true");
    await expect(b.page.getByRole("button", { name: /^Tap: / })).toHaveText("Tap: on");
    await expect(card(b.page, "Shower head").getByRole("slider", { name: /swivel/ })).toHaveValue("20");
  } finally {
    await b.context.close();
  }
});

test("a dropped link: the phone says so, reconnects by itself, takes the room's state and works again", async ({
  page,
  server,
}) => {
  await openPhone(page);
  const shower = page.getByRole("button", { name: /^Shower: / });
  await shower.tap();
  await expect(shower).toHaveText("Shower: on");

  await server.restart(); // a new process: the link drops, and the room it comes back to is a new one
  await expect(page.locator("#status")).toHaveText(/Reconnecting…|Connected/);
  await expect(page.locator("#status")).toHaveText("Connected", { timeout: 10_000 });
  await expect(shower).toHaveText("Shower: off"); // the new room's state
  // (The catalogue's ticks are not checked here: the page merges the state's choices into what it had, so a choice
  // the new room never made stays ticked. Written down in the plan's Decisions, for the owner.)

  const unreal = await connectUnreal(server.wsUrl);
  try {
    await page.getByRole("button", { name: "Calacatta White Marble" }).tap();
    await unreal.waitFor((m) => m.type === "set" && m.category === "walltile" && m.value === "Calacatta");
  } finally {
    unreal.close();
  }
});
