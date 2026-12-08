// The WebSocket side of the server: one WebSocketServer on the same HTTP server (and port) as Express.
// It owns the connections, parses every text message once, answers bad JSON, and hands each message to the
// feature that registered its "type", after checking it against that type's schema (rules §5). A message
// that fails the check, or that its handler refuses (MessageRefused), is answered to the sender only and
// changes nothing. Features never touch the WebSocketServer itself.
// Messages: docs/architecture/command-protocol.md.
import type { IncomingMessage, Server } from "http";
import type { Duplex } from "stream";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import type { WsError } from "../generated/common/ws-error";
import { MessageRefused } from "./errors";
import { schemaCheck, SchemaError } from "./validate";

export type Message = { type: string; [field: string]: unknown };
export type MessageHandler<T = Message> = (ws: WebSocket, msg: T) => void;
export type UpgradeHandler = (req: IncomingMessage, socket: Duplex, head: Buffer) => void;

export interface WsHub {
  /** Sends a message to every open connection. */
  broadcast(payload: unknown): void;
  /** Sends a message to one connection (a reply or an error). */
  send(ws: WebSocket, payload: unknown): void;
  /** A feature takes every message of this type. One feature per type. */
  on(type: string, handler: MessageHandler): void;
  /** The same, checked against a schema in schema/ first (its $id): a message that doesn't match is answered
   *  bad_command and never reaches the handler, which gets it typed as the schema's type. */
  on<T>(type: string, handler: MessageHandler<T>, schemaId: string): void;
  /** Runs when a screen connects, in registration order (e.g. to send it the current state). */
  onConnection(fn: (ws: WebSocket) => void): void;
  onClose(fn: (ws: WebSocket) => void): void;
  /** Binary messages (camera frames for head tracking). */
  onBinary(fn: (ws: WebSocket, data: Buffer) => void): void;
  /** Takes messages no feature registered, until server.ts is gone. Without one: a bad_command error. */
  fallback(fn: (ws: WebSocket, msg: unknown) => void): void;
  /** WebSocket upgrades under this path go elsewhere (the Pixel Streaming pass-through). */
  upgrade(pathPrefix: string, handler: UpgradeHandler): void;
  /** Takes over the HTTP server's upgrade requests. */
  attach(server: Server): void;
}

export function createWsHub(): WsHub {
  const wss = new WebSocketServer({ noServer: true });
  const handlers = new Map<string, MessageHandler>();
  const connectHooks: Array<(ws: WebSocket) => void> = [];
  const closeHooks: Array<(ws: WebSocket) => void> = [];
  const binaryHooks: Array<(ws: WebSocket, data: Buffer) => void> = [];
  const upgrades: Array<[string, UpgradeHandler]> = [];
  let fallback: ((ws: WebSocket, msg: unknown) => void) | null = null;

  const send = (ws: WebSocket, payload: unknown) => ws.send(JSON.stringify(payload));

  function refuse(ws: WebSocket, reason: MessageRefused["reason"], received: unknown) {
    send(ws, (reason === "bad_command" ? { type: "error", reason, received } : { type: "error", reason }) satisfies WsError);
  }

  // Other errors from a handler are not caught: they surface as they did before the hub (rules §5: never swallowed).
  function run(ws: WebSocket, msg: Message, handler: MessageHandler) {
    try {
      handler(ws, msg);
    } catch (e) {
      if (e instanceof MessageRefused) return refuse(ws, e.reason, msg);
      throw e;
    }
  }

  function onMessage(ws: WebSocket, raw: RawData, isBinary: boolean) {
    if (isBinary) {
      for (const fn of binaryHooks) fn(ws, raw as Buffer);
      return;
    }
    let msg: unknown;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return send(ws, { type: "error", reason: "bad_json" } satisfies WsError);
    }
    const type = typeof msg === "object" && msg !== null ? (msg as { type?: unknown }).type : undefined;
    const handler = typeof type === "string" ? handlers.get(type) : undefined;
    if (handler) return run(ws, msg as Message, handler);
    if (fallback) return fallback(ws, msg);
    refuse(ws, "bad_command", msg);
  }

  wss.on("connection", (ws) => {
    for (const fn of connectHooks) fn(ws);
    ws.on("close", () => { for (const fn of closeHooks) fn(ws); });
    ws.on("message", (raw, isBinary) => onMessage(ws, raw, isBinary));
  });

  return {
    broadcast(payload) {
      const out = JSON.stringify(payload);
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) client.send(out);
      }
    },
    send,
    on<T>(type: string, handler: MessageHandler<T>, schemaId?: string) {
      if (handlers.has(type)) throw new Error(`ws-hub: "${type}" already has a handler`);
      if (schemaId === undefined) return void handlers.set(type, handler as MessageHandler);
      const check = schemaCheck<T>(schemaId, `a ${type} message`); // a wrong id stops start-up here
      handlers.set(type, (ws, msg) => {
        let checked: T;
        try {
          checked = check(msg);
        } catch (e) {
          if (e instanceof SchemaError) throw new MessageRefused("bad_command");
          throw e;
        }
        handler(ws, checked);
      });
    },
    onConnection: (fn) => void connectHooks.push(fn),
    onClose: (fn) => void closeHooks.push(fn),
    onBinary: (fn) => void binaryHooks.push(fn),
    fallback(fn) { fallback = fn; },
    upgrade: (prefix, handler) => void upgrades.push([prefix, handler]),
    attach(server) {
      server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const other = upgrades.find(([prefix]) => (req.url || "").startsWith(prefix));
        if (other) return other[1](req, socket, head);
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
      });
    },
  };
}
