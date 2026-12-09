// The phone's always-on microphone: asked for when the page opens, on until the session ends or the page closes.
// Speech detection runs here (SpeechDetector); each stretch of speech goes out as a small WAV, one at a time, and if
// people keep talking only the latest waiting stretch is kept. Nothing is recorded: each stretch is sent and dropped.
import { SpeechDetector } from "./detector";
import { toWav } from "./wav";

export type MicState = "off" | "listening" | "hearing" | "thinking";

/** The ScriptProcessor's buffer: ~46 ms at 44.1 kHz. */
const FRAME_SAMPLES = 2048;
/** After a tap on the mic, what is said this long goes straight to the system (X-Listen: direct). */
export const DIRECT_MS = 10_000;

/** The parts of the browser the microphone uses, so tests can give their own. */
export interface MicDeps {
  /** Undefined where the browser allows no microphone (plain http, other than localhost). */
  getUserMedia: ((constraints: MediaStreamConstraints) => Promise<MediaStream>) | undefined;
  createContext(): AudioContext;
  now(): number;
  /** Keeps the screen on while listening, where the browser can. */
  wakeLock: (() => Promise<WakeLockSentinel>) | undefined;
}

export function browserMicDeps(): MicDeps {
  const md = navigator.mediaDevices as MediaDevices | undefined;
  return {
    getUserMedia: md?.getUserMedia ? (c) => md.getUserMedia(c) : undefined,
    // Older iPads have only the prefixed name.
    createContext: () =>
      new (window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!)(),
    now: () => performance.now(),
    wakeLock: "wakeLock" in navigator ? () => navigator.wakeLock.request("screen") : undefined,
  };
}

export class Microphone {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private listening = false;
  private wakeLock: WakeLockSentinel | null = null;
  private muteUntil = 0;
  private readonly detector = new SpeechDetector();
  private busy = false;
  private queued: Blob | null = null;
  private directUntil = 0;

  constructor(
    private readonly deps: MicDeps,
    private readonly show: (state: MicState, text: string) => void,
    /** Sends a stretch of speech (`direct`: said within DIRECT_MS of a tap on the mic); settles when the answer has
     * been dealt with. */
    private readonly send: (wav: Blob, direct: boolean) => Promise<void>,
  ) {}

  /** Asks for the mic (the first time), or wakes it up. The mic button calls it too. */
  async start(): Promise<void> {
    if (this.listening) return this.resume();
    if (!this.deps.getUserMedia) return this.show("off", "Mic needs https"); // browsers allow the mic only on https or localhost
    let stream: MediaStream;
    try {
      stream = await this.deps.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      return this.show("off", "Microphone blocked: tap to try again");
    }
    this.stream = stream;
    const ctx = this.deps.createContext();
    this.ctx = ctx;
    const source = ctx.createMediaStreamSource(stream);
    // shortcut: ScriptProcessor is deprecated but runs everywhere incl. iOS; move to an AudioWorklet if a browser
    // drops it.
    const node = ctx.createScriptProcessor(FRAME_SAMPLES, 1, 1);
    node.onaudioprocess = (e) => this.frame(e.inputBuffer.getChannelData(0), ctx.sampleRate);
    source.connect(node);
    node.connect(ctx.destination); // must be connected to run; it writes nothing, so it stays silent
    this.listening = true;
    return this.resume();
  }

  /** Audio may be suspended (iPhone: until a tap; any page hidden): starts it again where the browser lets it. */
  async resume(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== "running") {
      try {
        await ctx.resume();
      } catch {
        // still suspended: says so below
      }
    }
    if (ctx.state === "running") {
      this.show("listening", "Listening");
      void this.keepAwake();
    } else this.show("off", "Tap to start listening"); // iPhone: audio needs one tap first
  }

  /** A tap on the mic: starts or wakes it; while it listens, "the next thing I say is for you": what is said in the
   * next DIRECT_MS skips the server's is-it-for-me check. */
  async tap(): Promise<void> {
    if (!this.listening || this.ctx?.state !== "running") return this.start();
    this.directUntil = this.deps.now() + DIRECT_MS;
    this.show("listening", "Go ahead, I'm listening");
    setTimeout(() => {
      if (this.deps.now() >= this.directUntil && !this.busy && !this.detector.hearing)
        this.show("listening", "Listening");
    }, DIRECT_MS + 100);
  }

  /** A tap anywhere: wakes the audio if the browser had suspended it. */
  tapped(): void {
    if (this.listening && this.ctx?.state !== "running") void this.resume();
  }

  /** The system is speaking: ignore what the mic hears (it would hear itself) until `unmute()`. */
  mute(): void {
    this.muteUntil = Infinity;
  }

  /** The system has finished speaking; the room's echo dies down for a moment more. */
  unmute(): void {
    this.muteUntil = this.deps.now() + 400;
  }

  /** The session is over: the mic goes fully off (the browser's recording indicator goes away). */
  stop(): void {
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.ctx?.close().catch(() => {});
    this.listening = false;
  }

  /** One frame of sound (the browser reuses its buffer, so it is copied). */
  frame(input: Float32Array, sampleRate: number): void {
    const heard = this.detector.push(new Float32Array(input), sampleRate, this.deps.now() < this.muteUntil);
    if (heard?.kind === "start" && !this.busy) this.show("hearing", "Hearing…");
    if (heard?.kind === "short" && !this.busy) this.show("listening", "Listening");
    if (heard?.kind === "speech") void this.submit(new Blob([toWav(heard.frames, sampleRate)], { type: "audio/wav" }));
  }

  private async keepAwake(): Promise<void> {
    try {
      if (this.deps.wakeLock && !this.wakeLock) this.wakeLock = await this.deps.wakeLock();
    } catch {
      // not allowed (battery saver, or the page isn't visible): the screen may sleep
    }
    this.wakeLock?.addEventListener(
      "release",
      () => {
        this.wakeLock = null;
      },
      { once: true },
    );
  }

  private async submit(wav: Blob): Promise<void> {
    if (this.busy) {
      this.queued = wav;
      return;
    }
    this.busy = true;
    this.show("thinking", "Listening · thinking…");
    try {
      await this.send(wav, this.deps.now() < this.directUntil);
    } finally {
      this.busy = false;
      this.show("listening", "Listening");
      const next = this.queued;
      this.queued = null;
      if (next) void this.submit(next);
    }
  }
}
