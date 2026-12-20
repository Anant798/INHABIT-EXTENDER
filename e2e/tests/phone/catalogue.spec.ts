// The phone's catalogue in Chrome: every model row and every chip of every card sends its `set`, which reaches the
// stand-in Unreal and comes back ticked; the lighting table follows the mood; the Mockups send a whole design; the
// pairing rule's second change shows on the phone.
import { expect, test } from "../../fixtures/index.js";
import { card, fetchCatalogue, openPhone } from "../../fixtures/phone.js";

const FITTINGS = [
  { title: "Tap", key: "tap", label: "Tap" },
  { title: "Washbasin", key: "washbasin", label: "Washbasin" },
  { title: "Commode", key: "commode", label: "Commode" },
  { title: "Shower head", key: "showerhead", label: "Shower head" },
];

// Each card's chip rows (role group), in the page's order, and the category each sends.
const CHIP_ROWS: Array<{ title: string; categories: string[] }> = [
  { title: "Tap", categories: ["tapfinish"] },
  { title: "Washbasin", categories: ["washbasinfinish"] },
  { title: "Commode", categories: ["commodefinish", "commodelidfinish"] },
  { title: "Shower head", categories: ["showerheadfinish"] },
  { title: "Wall tiles", categories: ["walltile"] },
  { title: "Lighting", categories: ["lighting"] },
  { title: "Shower screen frame", categories: ["screenfinish"] },
];

for (const f of FITTINGS)
  test(`${f.title}: every model row puts it in the room, ticks it and opens it in 3D`, async ({ page, unreal }) => {
    await openPhone(page);
    const catalogue = await fetchCatalogue(page);
    // The tap's card runs before any washbasin change and the washbasin's with the default deck tap... except the
    // Vox basin (C), which brings a wall tap: that's the pairing rule, tested below. Here the tap is set to a wall
    // tap first, so every washbasin goes in as sent.
    if (f.key === "washbasin") {
      const wallTap = page.getByRole("button", { name: /^Tap 2 \(/ });
      await wallTap.tap();
      await page.getByRole("button", { name: "Close" }).tap();
      await expect(wallTap).toHaveAttribute("aria-pressed", "true");
    }
    const options = catalogue[f.key];
    await expect(card(page, f.title).locator(".rows > button")).toHaveCount(options.length);
    for (const [i, option] of options.entries()) {
      const row = page.getByRole("button", { name: new RegExp(`^${f.label} ${i + 1} \\(`) });
      const from = unreal.mark();
      await row.tap();
      await unreal.waitFor((m) => m.type === "set" && m.category === f.key && m.value === option.value, { from });
      const viewer = page.getByRole("dialog", { name: `${f.label} ${i + 1} (${option.name})` });
      await expect(viewer).toBeVisible();
      await viewer.getByRole("button", { name: "Close" }).tap();
      await expect(viewer).toBeHidden();
      await expect(row).toHaveAttribute("aria-pressed", "true");
      await expect(card(page, f.title).locator(".rows > button[aria-pressed=true]")).toHaveCount(1);
    }
  });

for (const r of CHIP_ROWS)
  test(`${r.title}: every chip reaches Unreal and comes back ticked`, async ({ page, unreal }) => {
    await openPhone(page);
    const catalogue = await fetchCatalogue(page);
    const groups = card(page, r.title).getByRole("group");
    await expect(groups).toHaveCount(r.categories.length);
    for (const [g, category] of r.categories.entries()) {
      const chips = groups.nth(g).getByRole("button");
      const options = catalogue[category];
      await expect(chips).toHaveCount(options.length);
      // Last to first: the first option is the room's default, already ticked.
      for (const i of [...options.keys()].reverse()) {
        const chip = chips.nth(i);
        await expect(chip).toContainText(options[i].name);
        const from = unreal.mark();
        await chip.tap();
        await unreal.waitFor((m) => m.type === "set" && m.category === category && m.value === options[i].value, {
          from,
        });
        await expect(chip).toHaveAttribute("aria-pressed", "true");
        await expect(groups.nth(g).locator("[aria-pressed=true]")).toHaveCount(1);
      }
    }
  });

test("the commode's lid colours say which models they're for", async ({ page }) => {
  await openPhone(page);
  const catalogue = await fetchCatalogue(page);
  const withLid = catalogue.commode.flatMap((o, i) => (/lid/i.test(o.mount ?? "") ? [i + 1] : []));
  expect(withLid.length).toBeGreaterThan(0);
  const last = withLid.pop();
  const models = withLid.length ? `commodes ${withLid.join(", ")} and ${last}` : `commode ${last}`;
  await expect(card(page, "Commode").locator(".lidNote")).toHaveText(
    `Lid colour (${models}: the base takes the colour above)`,
  );
});

test("the lighting table shows the mood in the room, with every light", async ({ page }) => {
  await openPhone(page);
  const catalogue = await fetchCatalogue(page);
  const schedule = (await (await page.request.get("/assets/lighting.json")).json()) as {
    moods: Record<string, { hex: string; lights: Array<{ light: string }> }>;
  };
  const lighting = card(page, "Lighting");
  const chips = lighting.getByRole("group").getByRole("button");
  for (const [i, mood] of catalogue.lighting.entries()) {
    await chips.nth(i).tap();
    await expect(chips.nth(i)).toHaveAttribute("aria-pressed", "true");
    const d = schedule.moods[mood.value];
    await expect(lighting.locator(".sched code")).toHaveText(d.hex);
    await expect(lighting.locator(".sched tbody tr")).toHaveCount(d.lights.length);
    await expect(lighting.locator(".sched tbody tr").first().locator("td").first()).toHaveText(d.lights[0].light);
  }
});

test("Mockups: each design sends every item, and only it is ticked", async ({ page, unreal }) => {
  await openPhone(page);
  const mockups = (await (await page.request.get("/mockups")).json()) as Array<{ choices: Record<string, string> }>;
  const buttons = card(page, "Mockups").getByRole("button");
  await expect(buttons).toHaveCount(mockups.length);
  for (const [i, mockup] of mockups.entries()) {
    const from = unreal.mark();
    await page.getByRole("button", { name: `Mockup ${i + 1}`, exact: true }).tap();
    for (const [category, value] of Object.entries(mockup.choices))
      await unreal.waitFor((m) => m.type === "set" && m.category === category && m.value === value, { from });
    for (const [j] of mockups.entries()) await expect(buttons.nth(j)).toHaveAttribute("aria-pressed", String(i === j));
  }
});

test("the pairing rule: the Vox basin brings a wall tap, and the phone ticks both", async ({ page, unreal }) => {
  await openPhone(page);
  await expect(page.getByRole("button", { name: /^Tap 1 \(/ })).toHaveAttribute("aria-pressed", "true"); // a deck tap
  const vox = page.getByRole("button", { name: /^Washbasin 3 \(/ });
  await vox.tap();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await unreal.waitFor((m) => m.type === "set" && m.category === "washbasin" && m.value === "C");
  await unreal.waitFor((m) => m.type === "set" && m.category === "tap" && m.value === "B");
  await expect(vox).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /^Tap 2 \(/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#reply")).toContainText("needs a wall-mounted tap");
});
