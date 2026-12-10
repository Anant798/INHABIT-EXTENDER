// The smallest whole-system check: the built phone page in Chrome, on a server of its own, with a stand-in Unreal.
import { expect, test } from "../fixtures/index.js";

test("the phone page loads its cards, and a tapped chip reaches Unreal and comes back ticked", async ({
  page,
  unreal,
}) => {
  await unreal.waitFor((m) => m.type === "state"); // what Unreal gets on connect

  await page.goto("/");
  await expect(page.locator("section.card h2").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Wall tiles/i })).toBeVisible();

  const grey = page.getByRole("button", { name: "Grey Marble" });
  await expect(grey).toHaveAttribute("aria-pressed", "false"); // ticks show once the room's state is in
  await grey.tap();

  await unreal.waitFor((m) => m.type === "set" && m.category === "walltile" && m.value === "Grey");
  await expect(grey).toHaveAttribute("aria-pressed", "true");
});
