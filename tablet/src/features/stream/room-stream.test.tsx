import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RoomStream, STALL_CHECK_MS, STALL_CHECKS } from ".";

it("RoomStream: reloads the player when its video shows no new frame for 30 s, not while it plays", () => {
  vi.useFakeTimers();
  const { container } = render(<RoomStream />);
  const frame = container.querySelector<HTMLIFrameElement>("#room")!;
  let frames = 0; // the player page's video, as the iframe would show it once loaded
  const video = { currentTime: 0, getVideoPlaybackQuality: () => ({ totalVideoFrames: frames }) };
  const player = { querySelector: (s: string) => (s === "video" ? video : null) };
  Object.defineProperty(frame, "contentDocument", { get: () => player });
  const loads: string[] = [];
  Object.defineProperty(frame, "src", { get: () => "/stream/?x", set: (v: string) => loads.push(v) });

  for (let i = 0; i < STALL_CHECKS * 2; i++) {
    frames += 300;
    vi.advanceTimersByTime(STALL_CHECK_MS);
  }
  expect(loads).toEqual([]);
  // No new frames while the live video's time runs on (a WebRTC stream's time keeps going): still.
  for (let i = 0; i < STALL_CHECKS; i++) {
    video.currentTime += 10;
    vi.advanceTimersByTime(STALL_CHECK_MS);
  }
  expect(loads).toEqual(["/stream/?x"]); // the same address again: the player loads anew
});

it("RoomStream: stops watching when it goes", () => {
  vi.useFakeTimers();
  const { unmount } = render(<RoomStream />);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
