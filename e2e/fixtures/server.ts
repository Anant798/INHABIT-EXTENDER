// The real control server for one test: the built control-server/dist/main.js, on a free port, with its own state
// (in memory, so a new process is a new room). The voice and Python tools are pointed at an empty folder, so the
// server doesn't load Whisper at start-up and the tests don't depend on tools/setup.ps1; the voice suite will
// pass the real folder.
import { type ChildProcess, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SERVER_DIR = path.join(REPO, "control-server");
const MAIN = path.join(SERVER_DIR, "dist", "main.js");
const PAGES = path.join(REPO, "tablet", "dist", "index.html");
const START_TIMEOUT_MS = 15_000;

export interface RunningServer {
  port: number;
  /** http://localhost:<port> */
  url: string;
  /** ws://localhost:<port> */
  wsUrl: string;
  /** Everything the server printed (pino's JSON lines), for a failed test's report. */
  output: () => string;
  stop: () => Promise<void>;
}

/** A port nobody is listening on now. Another program could take it before the server does; unlikely on one PC. */
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

function checkBuilt() {
  const missing = [
    [MAIN, "control-server: npm run build"],
    [PAGES, "tablet: npm run build"],
  ].filter(([file]) => !fs.existsSync(file));
  if (missing.length)
    throw new Error(
      `Build first, the tests run the built server and pages:\n  ${missing.map((m) => m[1]).join("\n  ")}`,
    );
}

async function waitForHealth(url: string, child: ChildProcess, output: () => string): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error(`The server stopped at start-up (code ${child.exitCode}):\n${output()}`);
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`The server didn't answer /health within ${START_TIMEOUT_MS / 1000} s:\n${output()}`);
}

export async function startServer(env: Record<string, string> = {}): Promise<RunningServer> {
  checkBuilt();
  const port = await freePort();
  const noTools = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-e2e-tools-"));
  const child = spawn(process.execPath, [MAIN], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(port), LOG_LEVEL: "info", INHABIT_TOOLS: noTools, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d: Buffer) => (log += d.toString()));
  child.stderr.on("data", (d: Buffer) => (log += d.toString()));
  const output = () => log;

  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((r) => child.once("exit", r));
      child.kill();
      await exited;
    }
    fs.rmSync(noTools, { recursive: true, force: true });
  };

  const url = `http://localhost:${port}`;
  try {
    await waitForHealth(url, child, output);
  } catch (e) {
    await stop();
    throw e;
  }
  return { port, url, wsUrl: `ws://localhost:${port}`, output, stop };
}
