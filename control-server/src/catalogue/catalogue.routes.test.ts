import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import type { Catalogue } from "../generated/catalogue/catalogue";
import type { Mockups } from "../generated/catalogue/mockups";
import { catalogueRouter } from "./catalogue.routes";

async function serve(t: test.TestContext, catalogue: Catalogue, mockups = MOCKUPS): Promise<string> {
  const app = express();
  app.use(catalogueRouter(catalogue, mockups));
  app.use((_req, res) => void res.writeHead(404).end());
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

const SAMPLE = {
  tap: [{ value: "A", name: "Tap A" }],
  walltile: [{ value: "Grey", name: "Grey" }],
} as unknown as Catalogue;

const MOCKUPS: Mockups = [{ name: "Grey Spa", choices: { walltile: "Grey", tap: "A" } }];

test("GET /catalogue: the catalogue it was given, as plain JSON", async (t) => {
  const base = await serve(t, SAMPLE);
  const r = await fetch(`${base}/catalogue`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.equal(await r.text(), JSON.stringify(SAMPLE));
});

test("/catalogue: GET only, exact path; everything else passes on", async (t) => {
  const base = await serve(t, SAMPLE);
  for (const [method, url] of [
    ["HEAD", "/catalogue"],
    ["POST", "/catalogue"],
    ["GET", "/catalogue/"],
    ["GET", "/Catalogue"],
  ]) {
    assert.equal((await fetch(base + url, { method })).status, 404, `${method} ${url}`);
  }
});

test("GET /mockups: the designs it was given, as plain JSON", async (t) => {
  const base = await serve(t, SAMPLE);
  const r = await fetch(`${base}/mockups`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.equal(await r.text(), JSON.stringify(MOCKUPS));
});

test("/mockups: GET only, exact path; everything else passes on", async (t) => {
  const base = await serve(t, SAMPLE);
  for (const [method, url] of [
    ["HEAD", "/mockups"],
    ["POST", "/mockups"],
    ["GET", "/mockups/"],
    ["GET", "/Mockups"],
  ]) {
    assert.equal((await fetch(base + url, { method })).status, 404, `${method} ${url}`);
  }
});
