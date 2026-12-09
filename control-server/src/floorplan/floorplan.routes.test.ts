// POST /floorplan on its own: the router on a real server (random port) with a stand-in plan reader, without
// the rest of the server. Every reply is checked against schema/floorplan/.
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as http from "http";
import * as os from "os";
import * as path from "path";
import type { AddressInfo } from "net";
import express from "express";
import { createLogger } from "../core/logger";
import { validate } from "../core/validate";
import { floorplanController } from "./floorplan.controller";
import { floorplanRouter } from "./floorplan.routes";
import { FloorplanService } from "./floorplan.service";
import type { ReadPlan } from "./plan-reader";

async function setup(t: test.TestContext, read: ReadPlan) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-test-"));
  const errors: Array<Record<string, unknown>> = [];
  const log = createLogger("error", { write: (s: string) => void errors.push(JSON.parse(s)) });
  const calls: string[] = [];
  const app = express();
  app.use(
    floorplanRouter(
      floorplanController(
        new FloorplanService(
          async (f) => {
            calls.push(f);
            return read(f);
          },
          dir,
          () => "x",
        ),
      ),
      log,
    ),
  );
  const server = http.createServer(app).listen(0);
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((r) => server.once("listening", r));
  const url = `http://localhost:${(server.address() as AddressInfo).port}/floorplan`;
  const post = async (body: Buffer | string, type?: string) => {
    const r = await fetch(url, { method: "POST", headers: type ? { "Content-Type": type } : {}, body });
    assert.equal(r.headers.get("content-type"), "application/json");
    const json = (await r.json()) as Record<string, unknown>;
    validate(r.status === 200 ? "floorplan/plan.schema.json" : "floorplan/error.schema.json", json, "the reply");
    return { status: r.status, body: json };
  };
  return { post, calls, errors };
}

const ROOM = { w: 3300, d: 2600, door: null, scale: "the scale note 1:50", preview: "data:image/jpeg;base64,AA==" };

test("POST /floorplan: a drawing is read and the room comes back", async (t) => {
  const { post, calls } = await setup(t, async () => ROOM);
  assert.deepEqual(await post(Buffer.from("png"), "image/png"), { status: 200, body: ROOM });
  assert.match(calls[0], /inhabit-plan-x\.png$/);
});

test("POST /floorplan: a drawing the reader can't read answers 422 with its sentence", async (t) => {
  const { post } = await setup(t, async () => ({ error: "No room found on the drawing." }));
  assert.deepEqual(await post(Buffer.from("%PDF"), "application/pdf"), {
    status: 422,
    body: { error: "No room found on the drawing." },
  });
});

test("POST /floorplan: another type is refused with 415 before the body is read", async (t) => {
  const { post, calls } = await setup(t, async () => ROOM);
  for (const type of ["image/gif", undefined]) {
    assert.deepEqual(await post("x", type), { status: 415, body: { error: "Upload a PDF, PNG or JPEG floor plan." } });
  }
  assert.equal(calls.length, 0);
});

test("POST /floorplan: an unexpected failure answers 500 internal and is logged", async (t) => {
  const { post, errors } = await setup(t, async () => {
    throw new Error("disk full");
  });
  assert.deepEqual(await post(Buffer.from("x"), "image/jpeg"), { status: 500, body: { error: "internal" } });
  assert.equal(errors[0].msg, "Floor plan upload failed");
});
