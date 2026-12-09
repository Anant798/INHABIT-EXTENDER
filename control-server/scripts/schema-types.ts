// Generates TypeScript types from the message contract (../schema/**/*.schema.json) into src/generated/, one
// file per schema. Run after changing a schema: `npm run schema:types`. With --check it only compares, and fails
// when a generated file is missing, stale or left over (npm test runs this).
import * as fs from "fs";
import * as path from "path";
import { compile } from "json-schema-to-typescript";

const SCHEMA_DIR = path.join(__dirname, "..", "..", "schema");
const OUT_DIR = path.join(__dirname, "..", "src", "generated");
const check = process.argv.includes("--check");

async function main() {
  const want = new Map<string, string>();
  for (const rel of (fs.readdirSync(SCHEMA_DIR, { recursive: true }) as string[]).sort()) {
    if (!rel.endsWith(".schema.json")) continue;
    const schemaPath = rel.split(path.sep).join("/");
    const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, rel), "utf8")) as Parameters<typeof compile>[0] & {
      title: string;
    };
    const ts = await compile(schema, schema.title, {
      cwd: path.join(SCHEMA_DIR, path.dirname(rel)), // a $ref to another file is relative to this one, as Ajv reads it from $id
      bannerComment: `// Generated from schema/${schemaPath} by \`npm run schema:types\`. Don't edit: change the schema and regenerate.`,
      additionalProperties: false, // only where a schema allows extra fields does the type allow them
      style: { singleQuote: false, printWidth: 120 },
    });
    want.set(schemaPath.replace(/\.schema\.json$/, ".ts"), ts);
  }

  const have = fs.existsSync(OUT_DIR)
    ? (fs.readdirSync(OUT_DIR, { recursive: true }) as string[])
        .filter((f) => f.endsWith(".ts"))
        .map((f) => f.split(path.sep).join("/"))
    : [];
  const problems: string[] = [];
  for (const [rel, ts] of want) {
    const file = path.join(OUT_DIR, rel);
    const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null;
    if (current === ts) continue;
    if (check) problems.push(`${rel} is ${current === null ? "missing" : "out of date"}`);
    else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, ts);
    }
  }
  for (const rel of have.filter((f) => !want.has(f))) {
    if (check) problems.push(`${rel} has no schema`);
    else fs.rmSync(path.join(OUT_DIR, rel));
  }
  if (problems.length) {
    process.stderr.write(
      `Generated types don't match schema/ (run npm run schema:types):\n  ${problems.join("\n  ")}\n`,
    );
    process.exit(1);
  }
}

main().catch((e) => {
  process.stderr.write(`${(e as Error).stack ?? e}\n`);
  process.exit(1);
});
