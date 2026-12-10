// Integration: GET /catalogue and GET /mockups over the wire. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";

test("GET /catalogue returns product info per category", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;

  const catalogue = (await (await fetch(`http://localhost:${port}/catalogue`)).json()) as Record<string, unknown[]>;
  assert.ok(Array.isArray(catalogue.tap) && catalogue.tap.length === 4);

  server.close();
});

test("GET /mockups returns the four ready-made designs", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;

  const mockups = (await (await fetch(`http://localhost:${port}/mockups`)).json()) as { name: string }[];
  assert.deepEqual(
    mockups.map((m) => m.name),
    ["Calacatta Ivory", "Noir & Gold", "Emerald Retreat", "Grey Spa"],
  );

  server.close();
});
