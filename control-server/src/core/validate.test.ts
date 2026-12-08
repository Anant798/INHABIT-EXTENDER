import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { createAjv, readSchemas, validate, SchemaError, SCHEMA_DIR } from "./validate";
import { errorBody, BadRequest } from "./errors";

test("validate: every schema in schema/ loads, with its path as its $id", () => {
  const schemas = readSchemas();
  assert.ok(schemas.length >= 3);
  for (const [rel, s] of schemas) assert.equal(s.$id, rel);
  const ajv = createAjv();
  for (const [rel] of schemas) assert.ok(ajv.getSchema(rel), rel);
});

test("validate: returns the data when it matches; throws SchemaError naming every problem when not", () => {
  const ok = { type: "error", reason: "bad_json" };
  assert.equal(validate("common/ws-error.schema.json", ok, "reply"), ok);
  assert.throws(
    () => validate("common/ws-error.schema.json", { type: "oops", reason: "nope", extra: 1 }, "reply"),
    (e: unknown) => {
      assert.ok(e instanceof SchemaError);
      assert.match(e.message, /^reply doesn't match its schema/);
      assert.equal(e.problems.length, 3); // allErrors: the type, the reason and the extra field at once
      assert.ok(e.problems.some((p) => p.includes('unknown "extra"')));
      return true;
    },
  );
  assert.throws(() => validate("nope/nope.schema.json", {}, "x"), /No schema "nope\/nope\.schema\.json"/);
});

test("validate: a schema whose $id isn't its path is refused at load", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-schema-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "a"));
  fs.writeFileSync(path.join(dir, "a", "x.schema.json"), JSON.stringify({ $id: "b/x.schema.json", type: "object" }));
  assert.throws(() => createAjv(dir), /schema\/a\/x\.schema\.json: its \$id must be "a\/x\.schema\.json"/);
});

test("validate: the server's error replies match the contract", () => {
  validate("common/error.schema.json", errorBody(new BadRequest("No text.", [{ field: "text" }])).body, "HTTP error");
  validate("common/error.schema.json", errorBody(new Error("x")).body, "HTTP 500");
  validate("common/ws-error.schema.json", { type: "error", reason: "bad_command", received: 42 }, "ws error");
});

test("validate: SCHEMA_DIR is the repository's schema/ folder", () => {
  assert.ok(fs.existsSync(path.join(SCHEMA_DIR, "README.md")));
});
