import { expect, it, vi } from "vitest";
import { STALL_CHECK_MS, STALL_CHECKS, streamSrc, watchStall } from ".";

it("streamSrc: the player page through this host, its signalling on wss when the page is https", () => {
  expect(streamSrc({ protocol: "https:", host: "x.trycloudflare.com" })).toBe(
    "/stream/?ss=wss%3A%2F%2Fx.trycloudflare.com%2Fstream-ws&AutoConnect=true&AutoPlayVideo=true&StartVideoMuted=true&HideUI=true&MatchViewportRes=true",
  );
  expect(streamSrc({ protocol: "http:", host: "localhost:8787" })).toMatch(
    /^\/stream\/\?ss=ws%3A%2F%2Flocalhost%3A8787/,
  );
});

it("watchStall: a picture with no new frame for 30 s is reloaded, once, then watched again", () => {
  vi.useFakeTimers();
  const frames = 5;
  const reload = vi.fn();
  const stop = watchStall(() => frames, reload);
  vi.advanceTimersByTime(STALL_CHECK_MS); // first look: 5 (was nothing)
  vi.advanceTimersByTime(STALL_CHECK_MS * (STALL_CHECKS - 1));
  expect(reload).not.toHaveBeenCalled(); // 20 s still
  vi.advanceTimersByTime(STALL_CHECK_MS);
  expect(reload).toHaveBeenCalledTimes(1); // 30 s still
  vi.advanceTimersByTime(STALL_CHECK_MS * (STALL_CHECKS - 1));
  expect(reload).toHaveBeenCalledTimes(1); // counting again from the reload
  stop();
  vi.advanceTimersByTime(STALL_CHECK_MS * 10);
  expect(reload).toHaveBeenCalledTimes(1);
});

it("watchStall: a playing picture is left alone; no video counts as still; an unreadable one is skipped", () => {
  vi.useFakeTimers();
  let frames: number | undefined = 0;
  const reload = vi.fn();
  const stop = watchStall(() => frames, reload);
  for (let i = 0; i < 10; i++) {
    frames = (frames ?? 0) + 300;
    vi.advanceTimersByTime(STALL_CHECK_MS);
  }
  expect(reload).not.toHaveBeenCalled();
  frames = undefined; // e.g. the player page not readable: no count either way
  vi.advanceTimersByTime(STALL_CHECK_MS * 10);
  expect(reload).not.toHaveBeenCalled();
  frames = -1; // no video at all
  vi.advanceTimersByTime(STALL_CHECK_MS * (STALL_CHECKS + 1));
  expect(reload).toHaveBeenCalledTimes(1);
  stop();
});
