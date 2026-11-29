// Offline speech in and out: ffmpeg (any audio -> 16 kHz WAV), whisper.cpp (speech-to-text),
// Piper (text-to-speech). Binaries come from tools/setup.ps1; override paths with env vars.
import { spawn } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { randomUUID } from "crypto";

const TOOLS = process.env.INHABIT_TOOLS || path.join(__dirname, "..", "..", "tools");
// Speech-to-text: Whisper large-v3-turbo, trained on many accents (Indian English included), on the graphics card
// (whisper-cuda: about 1 s a sentence). Without them: the CPU build and the small US/UK-trained base.en model.
const firstFile = (...p: string[]) => p.find((f) => fs.existsSync(f)) || p[p.length - 1];
const WHISPER_GPU = path.join(TOOLS, "bin", "whisper-cuda", "Release", "whisper-cli.exe");
const WHISPER = process.env.WHISPER_BIN || firstFile(WHISPER_GPU, path.join(TOOLS, "bin", "whisper", "Release", "whisper-cli.exe"));
const WHISPER_MODEL = process.env.WHISPER_MODEL ||
  firstFile(path.join(TOOLS, "models", "ggml-large-v3-turbo-q5_0.bin"), path.join(TOOLS, "models", "ggml-base.en.bin"));
// The big model on the CPU build: flash attention and beam search off, or it can't get its working memory.
const WHISPER_FLAGS = WHISPER !== WHISPER_GPU && WHISPER_MODEL.includes("large") ? ["-nfa", "-bs", "1", "-bo", "1", "-t", "4"] : [];
const PIPER = process.env.PIPER_BIN || path.join(TOOLS, "bin", "piper", "piper", "piper.exe");
const PIPER_VOICE = process.env.PIPER_VOICE || path.join(TOOLS, "models", "en_US-lessac-medium.onnx");
const FFMPEG = process.env.FFMPEG_BIN || "ffmpeg";

// Biases Whisper toward our vocabulary (the catalogue's own names), so "Calacatta" isn't heard as "color cadda".
const VOCAB_HINT =
  "Inhabit. Tap, commode, washbasin, shower head, wall tiles, lighting, floor plan, undo. Purist deck tap, " +
  "Purist wall-mount tap, Vive deck tap, Vive wall-mount tap, Veil oval vessel, Veil round, Vox rectangle basin, " +
  "Veil compact, Veil one-piece. Beige marble, grey, Calacatta, emerald, black and gold mosaic. Warm, daylight, " +
  "evening, night. Chrome, brushed brass, brushed bronze, matte black, white, biscuit, dune, shower screen frame.";

function run(cmd: string, args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${path.basename(cmd)} exited ${code}: ${err.slice(-300)}`))));
    if (stdin !== undefined) p.stdin.end(stdin);
  });
}

function tmp(ext: string) {
  return path.join(os.tmpdir(), `inhabit-${randomUUID()}.${ext}`);
}

export const sttAvailable = () => fs.existsSync(WHISPER) && fs.existsSync(WHISPER_MODEL);
export const ttsAvailable = () => fs.existsSync(PIPER) && fs.existsSync(PIPER_VOICE);

export async function transcribe(audio: Buffer): Promise<string> {
  const input = tmp("bin");
  const wav = tmp("wav");
  try {
    fs.writeFileSync(input, audio);
    await run(FFMPEG, ["-y", "-loglevel", "error", "-i", input, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav]);
    const text = await run(WHISPER, ["-m", WHISPER_MODEL, "-f", wav, "-nt", "-np", "-l", "en", ...WHISPER_FLAGS, "--prompt", VOCAB_HINT]);
    // Whisper marks silence/noise as "[BLANK_AUDIO]" or "(music)"; treat as nothing heard.
    return text.replace(/\[[^\]]*\]|\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  } finally {
    fs.rmSync(input, { force: true });
    fs.rmSync(wav, { force: true });
  }
}

// One transcription of a second of silence at start-up: the first graphics-card run compiles the engine for the
// card (half a minute on a new card the build predates), so a visitor's first sentence doesn't wait for it.
export function warmUp() {
  if (!sttAvailable()) return;
  const wav = tmp("wav");
  run(FFMPEG, ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "1", "-c:a", "pcm_s16le", wav])
    .then(() => run(WHISPER, ["-m", WHISPER_MODEL, "-f", wav, "-nt", "-np", "-l", "en", ...WHISPER_FLAGS]))
    .then(() => console.log("  speech-to-text: warmed up"), (e) => console.warn("[voice] warm-up failed:", (e as Error).message))
    .finally(() => fs.rmSync(wav, { force: true }));
}
export const sttModel = () => `${path.basename(WHISPER_MODEL)} on ${WHISPER === WHISPER_GPU ? "the graphics card" : "the processor"}`;

export async function speak(text: string): Promise<Buffer> {
  const wav = tmp("wav");
  try {
    await run(PIPER, ["--model", PIPER_VOICE, "--output_file", wav], text);
    return fs.readFileSync(wav);
  } finally {
    fs.rmSync(wav, { force: true });
  }
}
