// Every setting the control server reads from the environment, with its default. The only place that reads
// process.env (rulebook §6): a bad value stops start-up with a message naming it, instead of a silent fallback.
// Every variable is listed in control-server/.env.example.
import * as path from "path";

export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface Config {
  /** HTTP + WebSocket port the phone, the TV and Unreal connect to. */
  port: number;
  /** Pixel Streaming's player page and signalling server on this PC, passed through under /stream. */
  streamPort: number;
  /** tools/ folder: Python, Whisper, Piper, models, the floor-plan reader and head tracker. */
  toolsDir: string;
  /** Python with torch, for the floor-plan reader and head tracker. */
  python: string;
  /** Overrides for the voice tools; unset = voice.ts picks the best installed one. */
  whisperBin?: string;
  whisperModel?: string;
  /** Whisper's "no speech" threshold (0 to 1): lower says "nothing was said" sooner, so room noise stays empty. */
  whisperNoSpeechThreshold: number;
  piperBin: string;
  piperVoice: string;
  ffmpegBin: string;
  logLevel: LogLevel;
  dataDir?: string;
  templateWriteCidrs?: string;
  customerSyncUrl?: string;
  customerSyncDeviceToken?: string;
}

export class ConfigError extends Error {}

type Env = Record<string, string | undefined>;

// The repository's tools/ folder, from control-server/dist/core (compiled) or control-server/src/core (ts-node).
const DEFAULT_TOOLS = path.join(__dirname, "..", "..", "..", "tools");

export function loadConfig(env: Env = process.env): Config {
  const problems: string[] = [];
  // An empty variable counts as unset, as the old `process.env.X || default` did.
  const str = (name: string): string | undefined => (env[name] === "" ? undefined : env[name]);
  const port = (name: string, fallback: number): number => {
    const raw = str(name);
    if (raw === undefined) return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 65535) {
      problems.push(`${name} must be a port number from 1 to 65535 (got "${raw}")`);
      return fallback;
    }
    return n;
  };
  const fraction = (name: string, fallback: number): number => {
    const raw = str(name);
    if (raw === undefined) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 1) {
      problems.push(`${name} must be a number from 0 to 1 (got "${raw}")`);
      return fallback;
    }
    return n;
  };
  const logLevel = (): LogLevel => {
    const raw = str("LOG_LEVEL");
    // Silent under `node --test` (it sets NODE_TEST_CONTEXT in each test process), so test output stays readable.
    if (raw === undefined) return env.NODE_TEST_CONTEXT ? "silent" : "info";
    if ((LOG_LEVELS as readonly string[]).includes(raw)) return raw as LogLevel;
    problems.push(`LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")} (got "${raw}")`);
    return "info";
  };

  const toolsDir = str("INHABIT_TOOLS") ?? DEFAULT_TOOLS;
  const config: Config = {
    port: port("PORT", 8787),
    streamPort: port("STREAM_PORT", 8080),
    toolsDir,
    python: str("INHABIT_PYTHON") ?? path.join(toolsDir, "bin", "python", "python.exe"),
    whisperBin: str("WHISPER_BIN"),
    whisperModel: str("WHISPER_MODEL"),
    whisperNoSpeechThreshold: fraction("WHISPER_NO_SPEECH_THOLD", 0.5),
    piperBin: str("PIPER_BIN") ?? path.join(toolsDir, "bin", "piper", "piper", "piper.exe"),
    piperVoice: str("PIPER_VOICE") ?? path.join(toolsDir, "models", "en_US-lessac-medium.onnx"),
    ffmpegBin: str("FFMPEG_BIN") ?? "ffmpeg",
    logLevel: logLevel(),
    dataDir: str("INHABIT_DATA_DIR"),
    templateWriteCidrs: str("INHABIT_TEMPLATE_WRITE_CIDRS"),
    customerSyncUrl: str("INHABIT_CLOUD_API_URL") ?? str("INHABIT_CUSTOMER_SYNC_URL"),
    customerSyncDeviceToken: str("INHABIT_DEVICE_TOKEN") ?? str("INHABIT_CUSTOMER_SYNC_DEVICE_TOKEN"),
  };
  if(Boolean(config.customerSyncUrl)!==Boolean(config.customerSyncDeviceToken)) problems.push("INHABIT_CLOUD_API_URL and INHABIT_DEVICE_TOKEN must be set together");
  if(config.customerSyncUrl){try{const sync=new URL(config.customerSyncUrl);if(sync.protocol!=="https:"&&!(sync.protocol==="http:"&&(sync.hostname==="localhost"||sync.hostname==="127.0.0.1"||sync.hostname==="::1")))problems.push("INHABIT_CLOUD_API_URL must use HTTPS, except for a local development host");}catch{problems.push("INHABIT_CLOUD_API_URL must be a valid URL");}}
  if(config.customerSyncDeviceToken&&config.customerSyncDeviceToken.length<32)problems.push("INHABIT_DEVICE_TOKEN must be at least 32 characters");
  if (problems.length) throw new ConfigError(`Bad configuration, not starting:\n  ${problems.join("\n  ")}`);
  return config;
}

export const config: Readonly<Config> = Object.freeze(loadConfig());
