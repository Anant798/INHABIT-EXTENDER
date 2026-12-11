// The Tile studio in Chrome: a real picture through the browser's own shrinking (canvas), POST /tile-image, then
// {"type":"tile"} with its size, grout and finish; back to the catalogue tile and on again; a file that isn't a
// picture is refused on the phone and nothing reaches the room.
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "../../fixtures/index.js";
import { card, openPhone } from "../../fixtures/phone.js";

const PICTURE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "tablet",
  "assets",
  "tile-BlackGold.jpg",
);

test("a picture of a tile goes on the walls, with its size, grout and finish", async ({ page, unreal }) => {
  await openPhone(page);
  const tiles = card(page, "Wall tiles");
  const status = tiles.locator(".studio p.note");

  // Before a picture: Put on the walls asks for one, and nothing is sent.
  await tiles.getByRole("button", { name: "Put on the walls" }).tap();
  await expect(status).toHaveText("Pick a picture first.");

  await tiles.locator('input[type="file"]').setInputFiles(PICTURE);
  const on = await unreal.waitFor((m) => m.type === "tile" && m.on === true);
  expect(on.w).toBe(600);
  const height = tiles.getByRole("spinbutton", { name: "Tile height (mm)" });
  await expect(height).toHaveValue(String(on.h)); // the height the picture's shape suggests
  await expect(status).toHaveText(`Your tile is on the walls: 600 × ${String(on.h)} mm.`);
  await expect(tiles.locator(".pick span")).toHaveText("tile-BlackGold.jpg");
  // The server has the (shrunk) picture, as a JPEG, for Unreal to fetch.
  const image = await page.request.get("/tile-image");
  expect(image.ok()).toBe(true);
  expect(image.headers()["content-type"]).toContain("image/jpeg");
  // No catalogue wall tile is ticked while the studio's tile is on the walls.
  await expect(tiles.getByRole("group").locator("[aria-pressed=true]")).toHaveCount(0);

  let from = unreal.mark();
  await tiles.getByRole("spinbutton", { name: "Tile width (mm)" }).fill("900");
  await unreal.waitFor((m) => m.type === "tile" && m.on === true && m.w === 900, { from });
  from = unreal.mark();
  await tiles.getByRole("slider", { name: "Grout width" }).fill("2");
  await unreal.waitFor((m) => m.type === "tile" && m.grout === 2 && m.w === 900, { from });
  await expect(status).toHaveText(`Your tile is on the walls: 900 × ${String(on.h)} mm, 2 mm grout.`);
  from = unreal.mark();
  await tiles.getByLabel("Grout colour").fill("#aa2200");
  await unreal.waitFor((m) => m.type === "tile" && m.groutColor === "#aa2200", { from });
  from = unreal.mark();
  await tiles.getByRole("slider", { name: "Roughness, glossy to matte" }).fill("0.8");
  await unreal.waitFor((m) => m.type === "tile" && m.roughness === 0.8, { from });

  from = unreal.mark();
  await tiles.getByRole("button", { name: "Back to the catalogue tile" }).tap();
  await unreal.waitFor((m) => m.type === "tile" && m.on === false, { from });
  await expect(status).toContainText("The walls show the catalogue tile. Your picture is kept");
  await expect(tiles.getByRole("group").locator("[aria-pressed=true]")).toHaveCount(1);

  from = unreal.mark();
  await tiles.getByRole("button", { name: "Put on the walls" }).tap();
  const again = await unreal.waitFor((m) => m.type === "tile" && m.on === true, { from });
  expect(again).toMatchObject({ w: 900, grout: 2, groutColor: "#aa2200", roughness: 0.8 });
});

test("a file that isn't a picture is refused, and the room is told nothing", async ({ page, unreal }) => {
  await openPhone(page);
  const tiles = card(page, "Wall tiles");
  await tiles.locator('input[type="file"]').setInputFiles({
    name: "not-a-tile.png",
    mimeType: "image/png",
    buffer: Buffer.from("this is not a picture"),
  });
  await expect(tiles.locator(".studio p.note")).toContainText("Couldn't use that picture:");
  // A message the phone sends after the refusal arrives after anything the refusal might have sent.
  const from = unreal.mark();
  await page.getByRole("button", { name: "Flush", exact: true }).tap();
  await unreal.waitFor((m) => m.type === "flush", { from });
  expect(unreal.messages.filter((m) => m.type === "tile")).toEqual([]);
});
