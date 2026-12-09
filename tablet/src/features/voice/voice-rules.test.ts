import { describe, expect, it } from "vitest";
import {
  BOOST_PEAK,
  END_SILENCE_MS,
  MAX_BOOST,
  MAX_SPEECH_MS,
  PRE_ROLL_MS,
  SpeechDetector,
  START_MS,
  boost,
  toWav,
  WAV_RATE,
  type Heard,
} from ".";

const RATE = 16000;
const FRAME = 1600; // 100 ms

function run(d: SpeechDetector, ms: number, level: number, muted = false): Heard[] {
  const out: Heard[] = [];
  for (let t = 0; t < ms; t += 100) {
    const h = d.push(new Float32Array(FRAME).fill(level), RATE, muted);
    if (h) out.push(h);
  }
  return out;
}

describe("SpeechDetector", () => {
  it("quiet is nothing; speech starts after START_MS of sound and ends after END_SILENCE_MS of quiet", () => {
    const d = new SpeechDetector();
    expect(run(d, 2000, 0.001)).toEqual([]);
    expect(START_MS).toBeLessThanOrEqual(200);
    expect(run(d, 200, 0.2).map((h) => h.kind)).toEqual(["start"]);
    expect(run(d, 800, 0.2)).toEqual([]);
    const end = run(d, END_SILENCE_MS + 100, 0);
    expect(end.map((h) => h.kind)).toEqual(["speech"]);
    // The pre-roll (up to PRE_ROLL_MS before the start) is kept with the speech and the quiet after it.
    const frames = end[0].kind === "speech" ? end[0].frames : [];
    expect(frames.length * 100).toBeGreaterThan(1000 + END_SILENCE_MS);
    expect(frames.length * 100).toBeLessThanOrEqual(PRE_ROLL_MS + 1000 + END_SILENCE_MS);
  });

  it("a knock is too short; speech is cut at MAX_SPEECH_MS; nothing is heard while muted", () => {
    const d = new SpeechDetector();
    run(d, 1000, 0.001);
    expect(run(d, 200, 0.2).map((h) => h.kind)).toEqual(["start"]);
    expect(run(d, END_SILENCE_MS + 100, 0).map((h) => h.kind)).toEqual(["short"]);
    // Still talking at the cut: the next stretch starts straight away.
    expect(run(d, MAX_SPEECH_MS + 200, 0.2).map((h) => h.kind)).toEqual(["start", "speech", "start"]);
    const muted = new SpeechDetector();
    expect(run(muted, 3000, 0.2, true)).toEqual([]);
  });

  it("a sentence ends after 600 ms of quiet; hearing says whether speech is going on", () => {
    expect(END_SILENCE_MS).toBe(600);
    const d = new SpeechDetector();
    run(d, 1000, 0.001);
    expect(d.hearing).toBe(false);
    run(d, 500, 0.2);
    expect(d.hearing).toBe(true);
    expect(run(d, 500, 0)).toEqual([]);
    expect(run(d, 100, 0).map((h) => h.kind)).toEqual(["speech"]);
    expect(d.hearing).toBe(false);
  });
});

describe("toWav", () => {
  it("a 16 kHz mono 16-bit WAV, averaged down from the mic's rate, clipped to full scale", () => {
    const wav = toWav([new Float32Array(480).fill(0.5), new Float32Array(480).fill(-2)], 48000);
    const v = new DataView(wav);
    const text = (at: number, n: number) => String.fromCharCode(...new Uint8Array(wav, at, n));
    expect([text(0, 4), text(8, 4), text(12, 4), text(36, 4)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect([v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)]).toEqual([1, WAV_RATE, 16]);
    expect(v.getUint32(40, true)).toBe(320 * 2); // 960 samples at 48 kHz = 320 at 16 kHz
    expect(v.getUint32(4, true)).toBe(36 + 640);
    const samples = new Int16Array(wav, 44);
    expect([samples[0], samples[159], samples[160], samples[319]]).toEqual([16383, 16383, -32768, -32768]);
  });

  it("a quiet voice is lifted to BOOST_PEAK of full scale; a whisper at most MAX_BOOST times; loud stays", () => {
    const quiet = toWav([new Float32Array(160).fill(0.1)], WAV_RATE);
    expect(new Int16Array(quiet, 44)[0]).toBe(Math.trunc(BOOST_PEAK * 32767));
    const faint = Int16Array.from([100, -50]);
    boost(faint);
    expect([...faint]).toEqual([100 * MAX_BOOST, -50 * MAX_BOOST]);
    const loud = Int16Array.from([20000, -10000]); // gain under 1.2: left alone
    boost(loud);
    expect([...loud]).toEqual([20000, -10000]);
    const silent = new Int16Array(4);
    boost(silent);
    expect([...silent]).toEqual([0, 0, 0, 0]);
  });
});
