// The water's sounds, made on the TV page so they come out of the room's speakers: filtered noise, shaped per source.
// The shower's jets (heads A, B) bright and hard, its rain head (C) softer and lower; the tap a lighter, higher trickle;
// the flush a one-off rush, swirl, gurgle and refill (the lids are closed, so it is only heard). Nothing is recorded or
// played from a file: it is all generated here.

/** What the TV page plays. */
export interface WaterSounds {
  shower(on: boolean): void;
  /** The shower head changed: its sound follows (only heard while it runs). */
  showerHead(head: string | undefined): void;
  tap(on: boolean): void;
  flush(): void;
}

/** A running water's colour: low-pass cut-off (Hz), the peak's frequency (Hz), and its level. */
export type Tone = readonly [lowPass: number, peak: number, level: number];

const HEAD_TONES: Readonly<Record<string, Tone>> = {
  A: [9000, 2500, 0.55],
  B: [7000, 1800, 0.6],
  C: [4200, 900, 0.45],
};
export const TAP_TONE: Tone = [6500, 3200, 0.22];

/** The shower's tone for a head; a head with no tone of its own (or none chosen) sounds like A, the room's default. */
export function headTone(head: string | undefined): Tone {
  return (head && Object.hasOwn(HEAD_TONES, head) ? HEAD_TONES[head] : undefined) ?? HEAD_TONES.A;
}

/** Four seconds of looping noise: white, plus a low rumble (white noise smoothed, so mostly low frequencies). */
export function noiseSamples(length: number, random: () => number): Float32Array {
  const d = new Float32Array(length);
  for (let i = 0, b = 0; i < length; i++) {
    b = 0.97 * b + 0.03 * (random() * 2 - 1);
    d[i] = (random() * 2 - 1) * 0.35 + b * 3;
  }
  return d;
}

interface Voice {
  src: AudioBufferSourceNode;
  low: BiquadFilterNode;
  peak: BiquadFilterNode;
  out: GainNode;
  lfo: OscillatorNode;
  depth: GainNode;
}

/** The sounds on one AudioContext, the shower tuned to `head` (made when the first sound is needed: a page that never
 * runs the water makes none). */
export function createWaterSounds(
  ac: AudioContext,
  head: string | undefined,
  random: () => number = Math.random,
): WaterSounds {
  const noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
  noise.getChannelData(0).set(noiseSamples(noise.length, random));

  // noise -> low-pass -> peak -> level (wobbling a little) -> out
  const voice = (wobbleHz: number, wobble: number): Voice => {
    const src = ac.createBufferSource(),
      low = ac.createBiquadFilter(),
      peak = ac.createBiquadFilter(),
      gain = ac.createGain(),
      out = ac.createGain();
    src.buffer = noise;
    src.loop = true;
    low.type = "lowpass";
    peak.type = "peaking";
    peak.Q.value = 0.8;
    peak.gain.value = 6;
    const lfo = ac.createOscillator(),
      depth = ac.createGain();
    lfo.frequency.value = wobbleHz;
    depth.gain.value = wobble;
    lfo.connect(depth).connect(gain.gain);
    src.connect(low).connect(peak).connect(gain).connect(out).connect(ac.destination);
    out.gain.value = 0;
    src.start();
    lfo.start();
    return { src, low, peak, out, lfo, depth };
  };

  const running = (wobbleHz: number, wobble: number, tone: Tone) => {
    const v = voice(wobbleHz, wobble);
    let level = 0,
      on = false;
    const apply = (t: Tone) => {
      v.low.frequency.setTargetAtTime(t[0], ac.currentTime, 0.2);
      v.peak.frequency.setTargetAtTime(t[1], ac.currentTime, 0.2);
      level = t[2];
    };
    apply(tone);
    return {
      tune(t: Tone) {
        apply(t);
        if (on) v.out.gain.setTargetAtTime(level, ac.currentTime, 0.3);
      },
      set(o: boolean) {
        on = o;
        void ac.resume();
        v.out.gain.setTargetAtTime(on ? level : 0, ac.currentTime, on ? 0.25 : 0.4); // builds, then dies away
      },
    };
  };

  const shower = running(7.3, 0.06, headTone(head));
  const tap = running(4.1, 0.04, TAP_TONE);

  return {
    shower: (on) => shower.set(on),
    showerHead: (h) => shower.tune(headTone(h)),
    tap: (on) => tap.set(on),
    flush: () => {
      void ac.resume();
      const v = voice(3, 0),
        t = ac.currentTime,
        g = v.out.gain,
        f = v.low.frequency;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(0.75, t + 0.25); // the rush
      f.setValueAtTime(2600, t);
      v.peak.frequency.setValueAtTime(650, t);
      v.depth.gain.setValueAtTime(0.25, t + 0.4);
      f.linearRampToValueAtTime(1100, t + 2.6); // swirling down
      g.setTargetAtTime(0.35, t + 2.4, 0.3);
      v.lfo.frequency.setValueAtTime(9, t + 2.6);
      f.linearRampToValueAtTime(700, t + 3.6); // gurgle
      v.depth.gain.setTargetAtTime(0.02, t + 3.6, 0.2);
      f.setTargetAtTime(5000, t + 3.7, 0.3);
      v.peak.frequency.setTargetAtTime(3500, t + 3.7, 0.3);
      g.setTargetAtTime(0.12, t + 3.7, 0.3);
      g.setTargetAtTime(0, t + 6.2, 0.4); // the cistern refilling, then quiet
      v.src.stop(t + 8.5);
      v.lfo.stop(t + 8.5);
    },
  };
}
