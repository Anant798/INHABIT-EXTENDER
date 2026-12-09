import test from "node:test";
import assert from "node:assert/strict";
import { planExtension } from "./plan-types";

test("plan types: PDF, PNG and JPEG uploads, by Content-Type, parameters ignored", () => {
  assert.equal(planExtension("application/pdf"), ".pdf");
  assert.equal(planExtension("image/png"), ".png");
  assert.equal(planExtension("image/jpeg; charset=binary"), ".jpg");
  assert.equal(planExtension(" image/png "), ".png");
});

test("plan types: anything else is refused, including a missing type and a different case", () => {
  for (const t of [
    undefined,
    "",
    "image/gif",
    "text/plain",
    "IMAGE/PNG",
    "application/json",
    "constructor",
    "toString",
  ]) {
    assert.equal(planExtension(t), undefined, String(t));
  }
});
