// Command bus: the single hub voice, the tablet page and Unreal all talk to.
// A client sends {"type":"set","category":"tap","value":"B"} and every other
// client receives it. The bus also remembers the last value per category so a
// client that connects late (Unreal after a relaunch) can sync up over HTTP.
"use strict";
const http = require("http");
const { WebSocketServer } = require("ws");

const CATEGORIES = ["tap", "commode", "washbasin", "showerhead", "walltile", "lighting"];
const PORT = process.env.PORT || 8787;

function createServer() {
  const state = {}; // category -> value

  const httpServer = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/state") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(state));
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on("connection", (ws) => {
    // Sync the new client with what's already selected.
    ws.send(JSON.stringify({ type: "state", state }));

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        ws.send(JSON.stringify({ type: "error", reason: "bad_json" }));
        return;
      }
      if (msg.type !== "set" || !CATEGORIES.includes(msg.category) || typeof msg.value !== "string") {
        ws.send(JSON.stringify({ type: "error", reason: "bad_command", received: msg }));
        return;
      }
      state[msg.category] = msg.value;
      const out = JSON.stringify({ type: "set", category: msg.category, value: msg.value });
      for (const client of wss.clients) {
        if (client.readyState === 1 /* OPEN */) client.send(out);
      }
    });
  });

  return httpServer;
}

if (require.main === module) {
  createServer().listen(PORT, () => {
    console.log(`Command bus listening on ws://localhost:${PORT}`);
  });
}

module.exports = { createServer, CATEGORIES };
