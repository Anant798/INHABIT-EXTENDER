// The phone's View card and the shower head's angle in Chrome: the water pills, looking around (the dial by finger
// and by keys, the tilt slider, Centre), the TV's 2D/3D view, and the angle sliders; each reaches the stand-in Unreal,
// and what another screen sends shows on the phone.
import { expect, test } from "../../fixtures/index.js";
import { card, openPhone, touchDrag } from "../../fixtures/phone.js";

test("the water pills: shower and tap on and off, flush", async ({ page, unreal }) => {
  await openPhone(page);
  const shower = page.getByRole("button", { name: /^Shower: (on|off)$/ });
  const tap = page.getByRole("button", { name: /^Tap: (on|off)$/ });

  await shower.tap();
  await unreal.waitFor((m) => m.type === "water" && m.on === true);
  await expect(shower).toHaveText("Shower: on");
  await expect(shower).toHaveAttribute("aria-pressed", "true");
  let from = unreal.mark();
  await shower.tap();
  await unreal.waitFor((m) => m.type === "water" && m.on === false, { from });
  await expect(shower).toHaveText("Shower: off");

  await tap.tap();
  await unreal.waitFor((m) => m.type === "tap" && m.on === true);
  await expect(tap).toHaveText("Tap: on");
  from = unreal.mark();
  await tap.tap();
  await unreal.waitFor((m) => m.type === "tap" && m.on === false, { from });
  await expect(tap).toHaveText("Tap: off");

  await page.getByRole("button", { name: "Flush", exact: true }).tap();
  await unreal.waitFor((m) => m.type === "flush");

  // Another screen turns the shower on: the phone's pill follows.
  unreal.send({ type: "water", on: true });
  await expect(shower).toHaveText("Shower: on");
});

test("looking around: a finger round the dial, its keys, the tilt slider and Centre", async ({ page, unreal }) => {
  await openPhone(page);
  const dial = page.getByRole("slider", { name: /^Turn the view/ });
  const tilt = page.getByRole("slider", { name: "Tilt the view down or up" });

  // A finger from the top of the dial's ring round to its right: a quarter turn to the right.
  const ring = await page.locator("#dial circle").first().boundingBox();
  if (!ring) throw new Error("no ring");
  const c = { x: ring.x + ring.width / 2, y: ring.y + ring.height / 2 };
  const r = ring.width / 2;
  const start = unreal.mark();
  await touchDrag(page, { x: c.x, y: c.y - r }, { x: c.x + r * 0.7071, y: c.y - r * 0.7071 }, 5);
  await touchDrag(page, { x: c.x + r * 0.7071, y: c.y - r * 0.7071 }, { x: c.x + r, y: c.y }, 5);
  const turned = await unreal.waitFor((m) => m.type === "camera" && Math.abs(Number(m.yaw) - 90) <= 10, {
    from: start,
  });
  await expect(dial).toHaveAttribute("aria-valuenow", String(turned.yaw));

  await dial.focus();
  let from = unreal.mark();
  await page.keyboard.press("Home");
  await unreal.waitFor((m) => m.type === "camera" && m.yaw === 0, { from });
  from = unreal.mark();
  await page.keyboard.press("ArrowRight");
  await unreal.waitFor((m) => m.type === "camera" && m.yaw === 10 && m.pitch === 0, { from });
  await expect(dial).toHaveAttribute("aria-valuenow", "10");
  from = unreal.mark();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await unreal.waitFor((m) => m.type === "camera" && m.yaw === -10, { from });

  from = unreal.mark();
  await tilt.fill("30");
  await unreal.waitFor((m) => m.type === "camera" && m.yaw === -10 && m.pitch === 30, { from });

  from = unreal.mark();
  await page.getByRole("button", { name: "Centre the view" }).tap();
  await unreal.waitFor((m) => m.type === "camera" && m.yaw === 0 && m.pitch === 0, { from });
  await expect(dial).toHaveAttribute("aria-valuenow", "0");
  await expect(tilt).toHaveValue("0");

  // Another screen turns the view: the dial and the slider follow.
  unreal.send({ type: "camera", yaw: 45, pitch: -20 });
  await expect(dial).toHaveAttribute("aria-valuenow", "45");
  await expect(tilt).toHaveValue("-20");
});

test("the TV's view: 2D plan and back to the 3D room", async ({ page, unreal }) => {
  await openPhone(page);
  const toPlan = page.getByRole("button", { name: "2D plan on the screen" });
  await toPlan.tap();
  await unreal.waitFor((m) => m.type === "view" && m.mode === "plan");
  const to3d = page.getByRole("button", { name: "3D room on the screen" });
  await expect(to3d).toHaveAttribute("aria-pressed", "true");
  const from = unreal.mark();
  await to3d.tap();
  await unreal.waitFor((m) => m.type === "view" && m.mode === "3d", { from });
  await expect(toPlan).toHaveAttribute("aria-pressed", "false");
});

test("the shower head's angle: tilt, swivel, straight again, and another screen's angle", async ({ page, unreal }) => {
  await openPhone(page);
  const shower = card(page, "Shower head");
  const tilt = shower.getByRole("slider", { name: "Shower head tilt, down to up" });
  const swivel = shower.getByRole("slider", { name: "Shower head swivel, left to right" });

  await tilt.fill("12");
  await unreal.waitFor((m) => m.type === "angle" && m.pitch === 12 && m.yaw === 0);
  await expect(shower.locator("output").first()).toHaveText("12° up");
  await swivel.fill("-5");
  await unreal.waitFor((m) => m.type === "angle" && m.pitch === 12 && m.yaw === -5);
  await expect(shower.locator("output").nth(1)).toHaveText("-5° left");

  const from = unreal.mark();
  await shower.getByRole("button", { name: "Straight again" }).tap();
  await unreal.waitFor((m) => m.type === "angle" && m.pitch === 0 && m.yaw === 0, { from });
  await expect(tilt).toHaveValue("0");

  unreal.send({ type: "angle", pitch: -20, yaw: 25 });
  await expect(tilt).toHaveValue("-20");
  await expect(swivel).toHaveValue("25");
});
