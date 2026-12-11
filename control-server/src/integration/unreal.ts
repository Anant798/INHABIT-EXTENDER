// A stand-in Unreal for the contract tests (unreal-contract.test.ts): a WebSocket client that checks every message
// it gets against that message type's schema in schema/, on arrival, so a message nobody reads is checked too.
// Stricter than the schemas, which also describe what a client may send and so let extra fields through: a message
// from the server may carry only the fields its schema lists (a renamed field fails even when it isn't required).
// Unreal never sends anything, and never gets an error (errors go to the sender only).
import assert from "node:assert/strict";
import WebSocket from "ws";
import { createAjv } from "../core/validate";

// Every message the server sends to every screen, by type, with its schema's $id. The connect-time state comes first.
export const SERVER_MESSAGES: Readonly<Record<string, string>> = {
  state: "snapshot/state.schema.json",
  set: "room/set.schema.json",
  "session-ended": "room/session-ended.schema.json",
  camera: "view/camera.schema.json",
  view: "view/view.schema.json",
  layout: "layout/layout.schema.json",
  room: "layout/room.schema.json",
  moves: "layout/moves.schema.json",
  headtrack: "headtrack/headtrack.schema.json",
  head: "headtrack/head.schema.json",
  water: "fixtures/water.schema.json",
  tap: "fixtures/tap.schema.json",
  flush: "fixtures/flush.schema.json",
  angle: "fixtures/angle.schema.json",
  tile: "tile/tile.schema.json",
  voice: "voice/voice.schema.json",
};

export type Msg = { type: string; [field: string]: unknown };

const ajv = createAjv();

const fieldsOf = (schemaId: string): string[] =>
  Object.keys((ajv.getSchema(schemaId)!.schema as { properties: object }).properties);

/** What's wrong with one message from the server, by the contract: [] when nothing. Exported for its own test. */
export function contractProblems(msg: unknown, schemas: Readonly<Record<string, string>> = SERVER_MESSAGES): string[] {
  const type = typeof msg === "object" && msg !== null ? (msg as { type?: unknown }).type : undefined;
  const schemaId = typeof type === "string" && Object.hasOwn(schemas, type) ? schemas[type] : undefined;
  if (!schemaId) return [`no schema for a message of type ${JSON.stringify(type)}`];
  const check = ajv.getSchema(schemaId)!;
  const problems = check(msg)
    ? []
    : (check.errors ?? []).map((e) => `${e.instancePath || "(top)"} ${e.message ?? "is invalid"}`);
  const unlisted = (obj: unknown, id: string, at: string) => {
    if (typeof obj !== "object" || obj === null) return;
    const known = fieldsOf(id);
    for (const k of Object.keys(obj)) if (!known.includes(k)) problems.push(`${at}${k} isn't in ${id}`);
  };
  unlisted(msg, schemaId, "");
  if (type === "state") unlisted((msg as { tile?: unknown }).tile, SERVER_MESSAGES.tile, "tile."); // the one $ref'd message
  return problems;
}

export interface StandIn {
  ws: WebSocket;
  /** The next message, in order; fails if it breaks the contract. */
  next(): Promise<Msg>;
  /** Messages up to and including the first of this type. */
  until(type: string): Promise<Msg[]>;
  /** Closes the socket, then checks that every message received broke nothing. */
  close(): void;
}

function connect(port: number, schemas: Readonly<Record<string, string>>, who: string): Promise<StandIn> {
  const ws = new WebSocket(`ws://localhost:${port}`);
  // Queued from the moment the socket exists: the state comes as soon as it connects (see client.ts).
  const queue: Msg[] = [];
  const waiters: Array<(m: Msg) => void> = [];
  const broken: string[] = [];
  ws.on("message", (raw, isBinary) => {
    if (isBinary) return void broken.push("a binary message");
    const msg = JSON.parse(raw.toString()) as Msg;
    for (const p of contractProblems(msg, schemas)) broken.push(`${JSON.stringify(msg).slice(0, 200)}: ${p}`);
    if (waiters.length) waiters.shift()!(msg);
    else queue.push(msg);
  });
  const ok = (m: Msg) => {
    const p = contractProblems(m, schemas);
    assert.deepEqual(p, [], `${who} got a message that breaks the contract: ${JSON.stringify(m)}`);
    return m;
  };
  const next = async () => ok(queue.length ? queue.shift()! : await new Promise<Msg>((r) => waiters.push(r)));
  return new Promise((resolve, reject) => {
    ws.once("error", reject);
    ws.once("open", () =>
      resolve({
        ws,
        next,
        async until(type) {
          const out: Msg[] = [];
          for (;;) {
            const m = await next();
            out.push(m);
            if (m.type === type) return out;
          }
        },
        close() {
          ws.close();
          assert.deepEqual(broken, [], `${who} got messages that break the contract`);
        },
      }),
    );
  });
}

/** Unreal: every message checked; an error reply is a failure (Unreal sends nothing to be refused). */
export const standInUnreal = (port: number) => connect(port, SERVER_MESSAGES, "Unreal");

/** A phone: what Unreal gets, plus the error replies to what it sent. */
export const standInPhone = (port: number) =>
  connect(port, { ...SERVER_MESSAGES, error: "common/ws-error.schema.json" }, "the phone");
