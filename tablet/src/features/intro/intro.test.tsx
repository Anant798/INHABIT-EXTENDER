import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Intro, FADE_MS } from ".";

describe("Intro", () => {
  it("plays the landscape cut with sound; Skip fades it out, then it's gone", () => {
    vi.useFakeTimers();
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const { container } = render(<Intro orientation="landscape" />);
    const video = container.querySelector("video")!;
    expect(video.getAttribute("src")).toBe("/assets/intro-landscape.mp4");
    expect([video.muted, play.mock.calls.length]).toEqual([false, 1]);
    expect(container.querySelector<HTMLButtonElement>("#sound")?.hidden).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(container.querySelector("#intro")?.classList.contains("gone")).toBe(true);
    act(() => {
      vi.advanceTimersByTime(FADE_MS);
    });
    expect(container.querySelector("#intro")).toBeNull();
  });

  it("sound blocked: plays muted with Sound on; a key or the button turns the sound on", async () => {
    let calls = 0;
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() =>
      ++calls === 1 ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve(),
    );
    const { container } = render(<Intro orientation="portrait" />);
    const sound = await screen.findByRole("button", { name: /Sound on/ });
    const video = container.querySelector("video")!;
    expect([video.getAttribute("src"), video.muted]).toEqual(["/assets/intro-vertical.mp4", true]);
    fireEvent.keyDown(window, { key: "a" });
    expect(video.muted).toBe(false);
    expect(sound.hidden).toBe(true);
    video.muted = true;
    fireEvent.pointerDown(screen.getByRole("button", { name: "Skip" })); // Skip doesn't turn it on
    expect(video.muted).toBe(true);
    fireEvent.pointerDown(video);
    expect(video.muted).toBe(false);
  });

  it("can't play at all, or ends: it goes; with reduced motion it never shows", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("no"));
    const { container } = render(<Intro orientation="landscape" />);
    await vi.waitFor(() => expect(container.querySelector("#intro.gone")).not.toBeNull());

    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const ended = render(<Intro orientation="landscape" />);
    fireEvent(ended.container.querySelector("video")!, new Event("ended"));
    expect(ended.container.querySelector("#intro.gone")).not.toBeNull();

    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    const reduced = render(<Intro orientation="landscape" />);
    expect(reduced.container.querySelector("#intro")).toBeNull();
  });
});
