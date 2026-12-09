import { describe, expect, it } from "vitest";
import { createWaterSounds, headTone, noiseSamples, TAP_TONE } from "./water-sounds";

describe("water sounds", () => {
  it("each shower head has its tone; the rain head is lower and softer; an unknown or missing head sounds like A", () => {
    expect(headTone("A")).toEqual([9000, 2500, 0.55]);
    expect(headTone("C")[0]).toBeLessThan(headTone("A")[0]);
    expect(headTone("C")[2]).toBeLessThan(headTone("B")[2]);
    expect(headTone(undefined)).toEqual(headTone("A"));
    expect(headTone("Z")).toEqual(headTone("A"));
    expect(headTone("constructor")).toEqual(headTone("A"));
    expect(TAP_TONE[2]).toBeLessThan(headTone("A")[2]); // the tap is a lighter trickle
  });

  it("noise: the length asked for, the same from the same randomness, white plus a rumble", () => {
    let i = 0;
    const steps = () => (i = (i * 7 + 3) % 11) / 11;
    const a = noiseSamples(1000, steps);
    i = 0;
    expect(noiseSamples(1000, steps)).toEqual(a);
    expect(a.length).toBe(1000);
    expect(noiseSamples(3, () => 0.5)).toEqual(new Float32Array(3)); // the middle of the range: silence
    const loud = noiseSamples(2000, () => 1); // all the way up: the rumble builds to 3 x the white part's 0.35 ... + 1
    expect(loud[0]).toBeCloseTo(0.35 + 0.09, 5);
    expect(loud[1999]).toBeCloseTo(0.35 + 3, 3);
  });
});

// A stand-in for Web Audio: every node and parameter records what it is asked; nothing makes a sound.
function fakeAudio() {
  const log: string[] = [];
  const param = (name: string) => ({
    value: 0,
    setTargetAtTime: (v: number, t: number, k: number) => log.push(`${name} -> ${v} @${t} ~${k}`),
    setValueAtTime: (v: number, t: number) => log.push(`${name} = ${v} @${t}`),
    linearRampToValueAtTime: (v: number, t: number) => log.push(`${name} ramp ${v} @${t}`),
  });
  let n = 0;
  const node = (kind: string) => {
    const id = `${kind}${n++}`;
    const self = {
      id,
      type: "",
      buffer: null as unknown,
      loop: false,
      Q: param(`${id}.Q`),
      gain: param(`${id}.gain`),
      frequency: param(`${id}.frequency`),
      connect: (to: { id?: string }) => to,
      start: () => log.push(`${id} start`),
      stop: (t: number) => log.push(`${id} stop @${t}`),
    };
    return self;
  };
  const data = new Float32Array(8 * 4);
  const ac = {
    sampleRate: 8,
    currentTime: 10,
    destination: {},
    resumed: 0,
    resume() {
      this.resumed++;
      return Promise.resolve();
    },
    createBuffer: (_c: number, length: number) => ({ length, getChannelData: () => data }),
    createBufferSource: () => node("src"),
    createBiquadFilter: () => node("filter"),
    createGain: () => node("gain"),
    createOscillator: () => node("osc"),
  };
  return { ac, log, data };
}

describe("createWaterSounds", () => {
  it("makes a looping noise and two running waters, silent until turned on", () => {
    const { ac, log, data } = fakeAudio();
    createWaterSounds(ac as unknown as AudioContext, "C", () => 1);
    expect(data[0]).not.toBe(0); // the noise was written
    expect(log.filter((l) => l.endsWith("start"))).toHaveLength(4); // shower and tap: a source and a wobble each
    expect(log).toContain("filter1.frequency -> 4200 @10 ~0.2"); // the shower's low-pass, for the rain head C
    expect(log).toContain("filter8.frequency -> 6500 @10 ~0.2"); // the tap's
  });

  it("on builds to the level, off dies away; a new head is heard only while the shower runs", () => {
    const { ac, log } = fakeAudio();
    const s = createWaterSounds(ac as unknown as AudioContext, "A");
    log.length = 0;
    s.shower(true);
    s.showerHead("C");
    s.shower(false);
    s.showerHead("B");
    s.tap(true);
    expect(log).toEqual([
      "gain4.gain -> 0.55 @10 ~0.25",
      "filter1.frequency -> 4200 @10 ~0.2",
      "filter2.frequency -> 900 @10 ~0.2",
      "gain4.gain -> 0.45 @10 ~0.3",
      "gain4.gain -> 0 @10 ~0.4",
      "filter1.frequency -> 7000 @10 ~0.2",
      "filter2.frequency -> 1800 @10 ~0.2",
      "gain11.gain -> 0.22 @10 ~0.25",
    ]);
    expect(ac.resumed).toBe(3); // each on or off makes sure the page's audio is running
  });

  it("a flush: a rush, then quiet, and its nodes stop after 8.5 s", () => {
    const { ac, log } = fakeAudio();
    const s = createWaterSounds(ac as unknown as AudioContext, undefined);
    log.length = 0;
    s.flush();
    expect(log).toContain("gain18.gain ramp 0.75 @10.25");
    expect(log).toContain("gain18.gain -> 0 @16.2 ~0.4");
    expect(log.filter((l) => l.includes("stop"))).toEqual(["src14 stop @18.5", "osc19 stop @18.5"]);
  });
});
