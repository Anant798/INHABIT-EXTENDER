// Control Server: the hub voice, the tablet page and Unreal (via Pixel Streaming) all talk to.
// Replaces command-bus/server.js with the same wire protocol, plus state history (undo) and
// a product catalogue endpoint. A client sends {"type":"set","category":"tap","value":"B"}
// and every other client receives it; {"type":"undo"} reverts the last change for everyone.
import * as http from "http";
import * as fs from "fs";
import * as path from "path";
import { WebSocketServer, WebSocket } from "ws";

export const CATEGORIES = ["tap", "commode", "washbasin", "showerhead", "walltile", "lighting"] as const;
export type Category = (typeof CATEGORIES)[number];

interface SetCommand {
  type: "set";
  category: Category;
  value: string;
}

type ClientMessage = SetCommand | { type: "undo" };

const CATALOGUE: Record<string, unknown> = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "src", "catalogue.json"), "utf8"),
);

function isSetCommand(msg: unknown): msg is SetCommand {
  if (typeof msg !== "object" || msg === null) return false;
  const m = msg as Record<string, unknown>;
  return (
    m.type === "set" &&
    typeof m.category === "string" &&
    (CATEGORIES as readonly string[]).includes(m.category) &&
    typeof m.value === "string"
  );
}

export function createServer() {
  const state: Partial<Record<Category, string>> = {};
  // Undo history: each entry is {category, previousValue | undefined}. Capped so a long demo
  // session can't grow this list forever.
  const MAX_HISTORY = 100;
  const history: Array<{ category: Category; previous: string | undefined }> = [];

  function broadcast(wss: WebSocketServer, payload: unknown) {
    const out = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(out);
    }
  }

  function applySet(cmd: SetCommand) {
    history.push({ category: cmd.category, previous: state[cmd.category] });
    if (history.length > MAX_HISTORY) history.shift();
    state[cmd.category] = cmd.value;
  }

  function applyUndo(): { category: Category; value: string | undefined } | null {
    const entry = history.pop();
    if (!entry) return null;
    if (entry.previous === undefined) {
      delete state[entry.category];
    } else {
      state[entry.category] = entry.previous;
    }
    return { category: entry.category, value: state[entry.category] };
  }

  const httpServer = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/state") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(state));
      return;
    }
    if (req.method === "GET" && req.url === "/catalogue") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(CATALOGUE));
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on("connection", (ws) => {
    ws.send(JSON.stringify({ type: "state", state }));

    ws.on("message", (raw) => {
      let msg: unknown;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        ws.send(JSON.stringify({ type: "error", reason: "bad_json" }));
        return;
      }

      if (isSetCommand(msg)) {
        applySet(msg);
        broadcast(wss, { type: "set", category: msg.category, value: msg.value });
        return;
      }

      if (typeof msg === "object" && msg !== null && (msg as { type?: string }).type === "undo") {
        const reverted = applyUndo();
        if (reverted) {
          // value undefined means "back to nothing selected" -- tell clients to clear that category.
          broadcast(wss, { type: "set", category: reverted.category, value: reverted.value ?? "" });
        } else {
          ws.send(JSON.stringify({ type: "error", reason: "nothing_to_undo" }));
        }
        return;
      }

      ws.send(JSON.stringify({ type: "error", reason: "bad_command", received: msg }));
    });
  });

  return httpServer;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 8787;
  createServer().listen(PORT, () => {
    console.log(`Control server listening on ws://localhost:${PORT}`);
  });
}
