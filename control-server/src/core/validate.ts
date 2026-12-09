// Checks data against the shared message contract in schema/ (rules §5): JSON Schema draft 2020-12, with Ajv.
// Every *.schema.json under schema/ is loaded once, by its $id (its path there, e.g.
// "catalogue/catalogue.schema.json"). Used for files read from disk, WebSocket messages (the hub checks each
// registered type against its schema) and HTTP bodies (in the feature's route, e.g. voice/'s JSON body).
import * as fs from "fs";
import * as path from "path";
import Ajv2020, { type ErrorObject } from "ajv/dist/2020";

// The repository's schema/ folder, or the client package's (shipped next to the server), from
// control-server/dist/core (compiled) or control-server/src/core (ts-node). Not configurable: it is part of the build.
export const SCHEMA_DIR = path.join(__dirname, "..", "..", "..", "schema");

export class SchemaError extends Error {
  constructor(
    readonly problems: string[],
    what: string,
  ) {
    super(`${what} doesn't match its schema: ${problems.join("; ")}`);
    this.name = "SchemaError";
  }
}

// Every schema file under dir, as [path relative to dir with "/" separators, parsed JSON], sorted by path.
export function readSchemas(dir = SCHEMA_DIR): Array<[string, Record<string, unknown>]> {
  const out: Array<[string, Record<string, unknown>]> = [];
  for (const rel of (fs.readdirSync(dir, { recursive: true }) as string[]).sort()) {
    if (!rel.endsWith(".schema.json")) continue;
    out.push([
      rel.split(path.sep).join("/"),
      JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8")) as Record<string, unknown>,
    ]);
  }
  return out;
}

export function createAjv(dir = SCHEMA_DIR): Ajv2020 {
  // strict: unknown keywords and loose types are errors, not console warnings. allErrors: report every problem at once.
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  for (const [rel, schema] of readSchemas(dir)) {
    if (schema.$id !== rel)
      throw new Error(`schema/${rel}: its $id must be "${rel}" (got ${JSON.stringify(schema.$id)})`);
    ajv.addSchema(schema);
  }
  return ajv;
}

let shared: Ajv2020 | null = null;

const describe = (e: ErrorObject) =>
  e.keyword === "additionalProperties"
    ? `${e.instancePath || "(top)"} has unknown "${(e.params as { additionalProperty: string }).additionalProperty}"`
    : `${e.instancePath || "(top)"} ${e.message ?? "is invalid"}`;

// A checker for one schema, looked up now, so a wrong id fails at start-up rather than on the first message.
// The checker returns data typed as T when it matches; throws SchemaError naming every problem otherwise.
// `what` says what was checked, for the message ("catalogue.json", "a set message").
export function schemaCheck<T>(schemaId: string, what: string): (data: unknown) => T {
  shared ??= createAjv();
  const check = shared.getSchema(schemaId);
  if (!check) throw new Error(`No schema "${schemaId}" in ${SCHEMA_DIR}`);
  return (data) => {
    if (!check(data)) throw new SchemaError((check.errors ?? []).map(describe), what);
    return data as T;
  };
}

export function validate<T>(schemaId: string, data: unknown, what: string): T {
  return schemaCheck<T>(schemaId, what)(data);
}
