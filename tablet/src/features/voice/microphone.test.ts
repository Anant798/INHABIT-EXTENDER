import { describe, expect, it, vi } from "vitest";
import { fakeMic } from "../../test/fakes";
import { DIRECT_MS, Microphone, ReplyPlayer, type MicState } from ".";

function mic(opts?: Parameters<typeof fakeMic>[0], send = vi.fn(() => Promise.resolve())) {
  const fake = fakeMic(opts);
  const states: Array<[MicState, string]> = [];
  const m = new Microphone(fake.deps, (s, t) => states.push([s, t]), send);
  return { ...fake, m, states, send, last: () => states[states.length - 1] };
}

describe("Microphone", () => {
  it("no mic on plain http; a refusal says to tap and try again", async () => {
    const none = mic();
    const m = new Microphone({ ...none.deps, getUserMedia: undefined }, (s, t) => none.states.push([s, t]), none.send);
    await m.start();
    expect(none.last()).toEqual(["off", "Mic needs https"]);
    const blocked = mic({ allowed: false });
    await blocked.m.start();
    expect(blocked.last()).toEqual(["off", "Microphone blocked: tap to try again"]);
  });

  it("listens; audio the browser suspended needs a tap, which wakes it", async () => {
    const { m, ctx, last } = mic({ running: false });
    await m.start();
    expect(last()).toEqual(["off", "Tap to start listening"]);
    ctx.resume.mockImplementation(() => {
      ctx.state = "running";
      return Promise.resolve();
    });
    m.tapped();
    await vi.waitFor(() => expect(last()).toEqual(["listening", "Listening"]));
    await m.start(); // the button again: only wakes it (running now: no more resume)
    expect(ctx.resume).toHaveBeenCalledTimes(2); // tried at start, then on the tap
  });

  it("speech goes out as a WAV, one at a time; the latest waiting stretch follows", async () => {
    let answer = () => {};
    const send = vi.fn(() => new Promise<void>((r) => (answer = r)));
    const { m, play, states, last } = mic(undefined, send);
    await m.start();
    play(1000, 0.001);
    play(500, 0.2);
    expect(last()).toEqual(["hearing", "Hearing…"]);
    play(1000, 0);
    expect(last()).toEqual(["thinking", "Listening · thinking…"]);
    expect(send).toHaveBeenCalledOnce();
    const wav = (send.mock.calls[0] as unknown as [Blob])[0];
    expect([wav.type, wav.size > 44]).toEqual(["audio/wav", true]);
    // Two more stretches while the first is answered: only the latest goes next.
    play(500, 0.2);
    play(1000, 0);
    play(700, 0.2);
    play(1000, 0);
    expect(states.filter(([s]) => s === "hearing")).toHaveLength(1); // busy: the button keeps saying thinking
    answer();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    const second = (send.mock.calls[1] as unknown as [Blob])[0];
    expect(second.size).toBeGreaterThan(wav.size); // the 700 ms one
    answer();
    await vi.waitFor(() => expect(last()).toEqual(["listening", "Listening"]));
  });

  it("a tap while listening sends the next DIRECT_MS of speech as direct, then says Listening again", async () => {
    vi.useFakeTimers();
    try {
      const { m, play, send, last, advance } = mic();
      await m.tap(); // the first tap starts it
      expect(last()).toEqual(["listening", "Listening"]);
      await m.tap();
      expect(last()).toEqual(["listening", "Go ahead, I'm listening"]);
      play(1000, 0.001);
      play(500, 0.2);
      play(1000, 0);
      expect(send).toHaveBeenLastCalledWith(expect.any(Blob), true);
      await vi.advanceTimersByTimeAsync(0);
      advance(DIRECT_MS);
      play(500, 0.2);
      play(1000, 0);
      expect(send).toHaveBeenLastCalledWith(expect.any(Blob), false);
      await vi.advanceTimersByTimeAsync(0);
      await m.tap();
      advance(DIRECT_MS);
      vi.advanceTimersByTime(DIRECT_MS + 100);
      expect(last()).toEqual(["listening", "Listening"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the direct label stays while someone is still talking when the time runs out", async () => {
    vi.useFakeTimers();
    try {
      const { m, play, last, advance } = mic();
      await m.start();
      await m.tap();
      play(1000, 0.001);
      play(300, 0.2); // talking
      advance(DIRECT_MS);
      vi.advanceTimersByTime(DIRECT_MS + 100);
      expect(last()).toEqual(["hearing", "Hearing…"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a cough is dropped; nothing is heard while a reply plays, nor for 400 ms after", async () => {
    const { m, play, send, last, advance } = mic();
    await m.start();
    play(1000, 0.001);
    play(100, 0.2); // one 128 ms frame: with the pre-roll, under MIN_SPEECH_MS
    play(1000, 0);
    expect(last()).toEqual(["listening", "Listening"]);
    const audio = { play: vi.fn(() => Promise.resolve()), pause: vi.fn(), onended: null as null | (() => void) };
    const player = new ReplyPlayer(m, () => audio as unknown as HTMLAudioElement);
    player.play("UklGRg==");
    play(800, 0.2);
    play(1000, 0);
    audio.onended?.();
    play(300, 0.2);
    advance(500);
    play(1000, 0);
    expect(send).not.toHaveBeenCalled();
  });

  it("stop: the mic's tracks end and its audio closes", async () => {
    const { m, tracks, ctx } = mic();
    await m.start();
    m.stop();
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(ctx.close).toHaveBeenCalled();
  });
});

describe("ReplyPlayer", () => {
  it("plays the reply as a WAV, stopping the one before; nothing without audio; a blocked play unmutes", async () => {
    const made: Array<{ src: string; pause: ReturnType<typeof vi.fn> }> = [];
    const mute = { mute: vi.fn(), unmute: vi.fn() };
    let blocked = false;
    const player = new ReplyPlayer(mute, (src) => {
      const a = {
        src,
        pause: vi.fn(),
        play: () => (blocked ? Promise.reject(new Error("autoplay")) : Promise.resolve()),
      };
      made.push(a);
      return a as unknown as HTMLAudioElement;
    });
    player.play(undefined);
    expect(made).toHaveLength(0);
    player.play("AAA");
    blocked = true;
    player.play("BBB");
    expect(made.map((a) => a.src)).toEqual(["data:audio/wav;base64,AAA", "data:audio/wav;base64,BBB"]);
    expect(made[0].pause).toHaveBeenCalled();
    expect(mute.mute).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(mute.unmute).toHaveBeenCalled());
    player.pause();
    expect(made[1].pause).toHaveBeenCalled();
  });
});

describe("the browser's microphone", () => {
  it("uses getUserMedia, AudioContext (or the prefixed one) and the screen wake lock where they exist", async () => {
    const { browserMicDeps, newSession } = await import(".");
    const getUserMedia = vi.fn(() => Promise.resolve({} as MediaStream));
    const request = vi.fn(() => Promise.resolve({} as WakeLockSentinel));
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia }, wakeLock: { request } });
    class Ctx {}
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", Ctx);
    const deps = browserMicDeps();
    await deps.getUserMedia?.({ audio: true });
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(deps.createContext()).toBeInstanceOf(Ctx);
    await deps.wakeLock?.();
    expect(request).toHaveBeenCalledWith("screen");
    expect(deps.now()).toBeGreaterThan(0);
    vi.stubGlobal("navigator", {});
    expect([browserMicDeps().getUserMedia, browserMicDeps().wakeLock]).toEqual([undefined, undefined]);
    expect(newSession()).toMatch(/^tablet-[a-z0-9]{1,6}$/);
    vi.unstubAllGlobals();
  });

  it("keeps the screen awake while listening, and asks again once the browser lets it go", async () => {
    const fake = fakeMic();
    let release = () => {};
    const sentinel = {
      addEventListener: (_: string, fn: () => void) => (release = fn),
    } as unknown as WakeLockSentinel;
    const wakeLock = vi.fn(() => Promise.resolve(sentinel));
    const m = new Microphone({ ...fake.deps, wakeLock }, () => {}, vi.fn());
    await m.start();
    await vi.waitFor(() => expect(wakeLock).toHaveBeenCalledOnce());
    await m.resume();
    expect(wakeLock).toHaveBeenCalledOnce(); // still held
    release();
    await m.resume();
    await vi.waitFor(() => expect(wakeLock).toHaveBeenCalledTimes(2));
    const refused = new Microphone(
      { ...fake.deps, wakeLock: () => Promise.reject(new Error("no")) },
      () => {},
      vi.fn(),
    );
    await refused.start(); // the screen may sleep; the mic still listens
  });
});
