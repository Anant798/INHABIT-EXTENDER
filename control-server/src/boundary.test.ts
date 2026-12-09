// The modular monolith's boundaries (rules §4.1), checked on the source files:
// - another feature is imported only through its front door (index.ts), never a file inside it;
// - core/ never imports a feature (or the old top-level files); generated/ imports only generated/;
// - services and pure rules don't import Express or ws; controllers don't read files or spawn processes;
// - no import cycles.
// Feature = any folder directly under src/ other than core/ and generated/ (integration/, the whole-server tests
// and their helpers, counts as one: it too may use features only through their front doors; being tests, it may
// use ws). Top-level files (app.ts, main.ts)
// follow the front-door rule too.
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";

const SRC = path.join(__dirname, "..", "src"); // tests run from dist/; the rules are about the sources

type Files = Map<string, string>; // path relative to src, "/" separators -> source text

function readSources(dir: string): Files {
  const files: Files = new Map();
  for (const rel of (fs.readdirSync(dir, { recursive: true }) as string[]).sort()) {
    if (rel.endsWith(".ts")) files.set(rel.split(path.sep).join("/"), fs.readFileSync(path.join(dir, rel), "utf8"));
  }
  return files;
}

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g;

function importsOf(source: string): string[] {
  return [...source.matchAll(IMPORT)].map((m) => m[1]);
}

// A relative import resolved to a source file (x.ts or x/index.ts), or null for a package / Node module.
function resolve(files: Files, from: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  for (const candidate of [`${base}.ts`, `${base}/index.ts`]) if (files.has(candidate)) return candidate;
  return `${base}.ts`; // unknown: still checked by folder
}

const topFolder = (file: string): string | null => (file.includes("/") ? file.split("/")[0] : null);
const isFeature = (folder: string | null): folder is string =>
  folder !== null && folder !== "core" && folder !== "generated";
const isTest = (file: string) => file.endsWith(".test.ts") || file.startsWith("integration/"); // with its helpers

function checkBoundaries(files: Files): string[] {
  const problems: string[] = [];
  const graph = new Map<string, string[]>();

  for (const [file, source] of files) {
    const from = topFolder(file);
    const name = path.posix.basename(file);
    const role =
      name === "index.ts"
        ? "index"
        : /\.routes\.ts$/.test(name)
          ? "routes"
          : /\.controller\.ts$/.test(name)
            ? "controller"
            : "inner";
    const edges: string[] = [];

    for (const spec of importsOf(source)) {
      const target = resolve(files, file, spec);
      if (target === null) {
        const pkg = spec.startsWith("node:") ? spec.slice(5) : spec.split("/")[0];
        if (isFeature(from) && !isTest(file)) {
          if (role === "inner" && (pkg === "express" || pkg === "ws"))
            problems.push(`${file} imports ${spec}: services and rules don't see requests or sockets`);
          if (role === "controller" && ["fs", "child_process"].includes(pkg))
            problems.push(`${file} imports ${spec}: controllers don't read files or spawn processes`);
        }
        continue;
      }
      edges.push(target);
      const to = topFolder(target);
      if (from === "generated" && to !== "generated")
        problems.push(`${file} imports ${spec}: generated code imports only generated code`);
      if (from === "core" && to !== "core" && to !== "generated")
        problems.push(`${file} imports ${spec}: core/ never imports a feature`);
      if (isFeature(to) && to !== from && target !== `${to}/index.ts`)
        problems.push(`${file} imports ${spec}: use the ${to}/ front door ("${to}" index.ts), not a file inside it`);
    }
    graph.set(file, edges);
  }

  // Cycles: depth-first search; report each cycle once, from its first file in path order.
  const state = new Map<string, "visiting" | "done">();
  const reported = new Set<string>();
  const visit = (file: string, trail: string[]) => {
    if (state.get(file) === "done") return;
    if (state.get(file) === "visiting") {
      const cycle = trail.slice(trail.indexOf(file));
      const key = [...cycle].sort().join(",");
      if (!reported.has(key)) {
        reported.add(key);
        problems.push(`import cycle: ${[...cycle, file].join(" -> ")}`);
      }
      return;
    }
    state.set(file, "visiting");
    for (const next of graph.get(file) ?? []) if (graph.has(next)) visit(next, [...trail, file]);
    state.set(file, "done");
  };
  for (const file of graph.keys()) visit(file, []);
  return problems;
}

test("boundaries: the control server keeps the modular monolith's rules", () => {
  const files = readSources(SRC);
  files.delete("boundary.test.ts"); // this file: its sample imports below are strings, not imports
  assert.ok(
    files.has("app.ts") && files.has("core/ws-hub.ts") && files.has("catalogue/index.ts"),
    `sources found in ${SRC}`,
  );
  assert.deepEqual(checkBoundaries(files), []);
});

test("boundaries: the check catches each kind of break", () => {
  const files: Files = new Map([
    ["core/a.ts", `import { x } from "../room";`],
    ["generated/g.ts", `import type { C } from "../core/a";`],
    ["room/index.ts", `export * from "./room.service";`],
    ["room/room.service.ts", `import { Router } from "express";\nimport { y } from "../voice/voice.service";`],
    ["room/room.controller.ts", `import * as fs from "node:fs";`],
    ["room/room.routes.ts", `import { Router } from "express";`], // allowed
    ["room/room.service.test.ts", `import WebSocket from "ws";`], // tests may
    ["voice/index.ts", `export * from "./voice.service";`],
    ["voice/voice.service.ts", `import { z } from "../room";`], // through the front door: fine, but a cycle
    ["app.ts", `import { OPTIONS } from "./room/room.service";`],
  ]);
  const problems = checkBoundaries(files);
  const has = (re: RegExp) =>
    assert.ok(
      problems.some((p) => re.test(p)),
      `expected ${re} in:\n${problems.join("\n")}`,
    );
  has(/^core\/a\.ts .*core\/ never imports a feature/);
  has(/^generated\/g\.ts .*only generated/);
  has(/^room\/room\.service\.ts imports express/);
  has(/^room\/room\.service\.ts imports \.\.\/voice\/voice\.service: use the voice\/ front door/);
  has(/^room\/room\.controller\.ts imports node:fs/);
  has(/^app\.ts imports \.\/room\/room\.service: use the room\/ front door/);
  has(/^import cycle: room\/index\.ts -> room\/room\.service\.ts -> voice\/voice\.service\.ts -> room\/index\.ts$/);
  assert.ok(!problems.some((p) => /room\.routes\.ts|room\.service\.test\.ts/.test(p)), problems.join("\n"));
});
