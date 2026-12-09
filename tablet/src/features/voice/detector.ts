// Finds stretches of speech in the microphone's sound, a frame at a time (pure: the caller passes the frames and says
// when the mic must not listen). Each stretch goes to the server, which decides whether it was a request to the
// system or people talking (control-server voice/intent/addressed.ts).

/** Keep the start of the first word. */
export const PRE_ROLL_MS = 350;
/** This much loud sound starts a stretch of speech. */
export const START_MS = 120;
/** This much quiet ends it (shorter: the room reacts sooner; longer: fewer cut-off sentences). */
export const END_SILENCE_MS = 600;
/** Shorter is a cough or a knock. */
export const MIN_SPEECH_MS = 350;
export const MAX_SPEECH_MS = 12000;

export type Heard =
  /** Speech started. */
  | { kind: "start" }
  /** Speech ended: the whole stretch, the pre-roll included. */
  | { kind: "speech"; frames: Float32Array[] }
  /** It ended too short to be speech. */
  | { kind: "short" };

export class SpeechDetector {
  /** The room's background level; rises slowly even if the room stays loud. */
  private noiseFloor = 0.004;
  private preRoll: Float32Array[] = [];
  private speech: { frames: Float32Array[]; ms: number } | null = null;
  private loudMs = 0;
  private silentMs = 0;

  /** Is a stretch of speech going on now? */
  get hearing(): boolean {
    return this.speech !== null;
  }

  /** One frame of samples (a copy: the detector keeps it). `muted`: the system is speaking, the mic would hear
   * itself, so everything heard so far is dropped. */
  push(frame: Float32Array, sampleRate: number, muted: boolean): Heard | null {
    const ms = (frame.length / sampleRate) * 1000;
    if (muted) {
      this.speech = null;
      this.preRoll = [];
      this.loudMs = 0;
      return null;
    }
    let sum = 0;
    for (const v of frame) sum += v * v;
    const rms = Math.sqrt(sum / frame.length);
    const loud = rms > Math.max(this.noiseFloor * 3, 0.01);

    if (!this.speech) {
      this.noiseFloor = loud ? this.noiseFloor * 0.995 + rms * 0.005 : this.noiseFloor * 0.95 + rms * 0.05;
      this.preRoll.push(frame);
      while (this.preRoll.length * ms > PRE_ROLL_MS) this.preRoll.shift();
      this.loudMs = loud ? this.loudMs + ms : 0;
      if (this.loudMs < START_MS) return null;
      this.speech = { frames: this.preRoll.slice(), ms: this.preRoll.length * ms };
      this.silentMs = 0;
      return { kind: "start" };
    }
    this.speech.frames.push(frame);
    this.speech.ms += ms;
    this.silentMs = loud ? 0 : this.silentMs + ms;
    if (this.silentMs < END_SILENCE_MS && this.speech.ms < MAX_SPEECH_MS) return null;
    const done = this.speech;
    this.speech = null;
    this.preRoll = [];
    this.loudMs = 0;
    return done.ms - this.silentMs >= MIN_SPEECH_MS ? { kind: "speech", frames: done.frames } : { kind: "short" };
  }
}
