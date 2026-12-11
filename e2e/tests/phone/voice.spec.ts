// The voice bar's typed requests in Chrome: the sentence goes to POST /voice, the rules change the room, and the
// phone shows what was heard and the reply. (Speech itself, through the microphone and Whisper, is phase 5.)
import { expect, test } from "../../fixtures/index.js";
import { openPhone } from "../../fixtures/phone.js";

test("a typed request changes the room and shows the reply", async ({ page, unreal }) => {
  await openPhone(page);
  const box = page.getByRole("textbox", { name: "Type a request" });
  await box.fill("brass tap");
  await box.press("Enter");
  await unreal.waitFor((m) => m.type === "set" && m.category === "tapfinish" && m.value === "Brass");
  await expect(box).toHaveValue("");
  await expect(page.locator("#heard")).toHaveText("Heard: “brass tap”");
  await expect(page.locator("#reply")).not.toHaveText(/^(…)?$/);
  // The caption every screen gets.
  await unreal.waitFor((m) => m.type === "voice" && m.transcript === "brass tap");
});

test("a typed answer with no open question changes nothing", async ({ page, unreal }) => {
  await openPhone(page);
  const box = page.getByRole("textbox", { name: "Type a request" });
  await box.fill("Yes.");
  await box.press("Enter");
  await unreal.waitFor((m) => m.type === "voice" && m.transcript === "Yes.");
  await expect(page.locator("#reply")).toContainText("nothing to confirm");
  expect(unreal.messages.filter((m) => m.type === "set")).toEqual([]);
});
