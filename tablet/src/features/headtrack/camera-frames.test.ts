import { afterEach, describe, expect, it, vi } from "vitest";
import { FRAME, startCameraFrames } from ".";

function fakeCamera() {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const getUserMedia = vi.fn(() => Promise.resolve(stream));
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(new Blob(["jpeg"])));
  return { track, getUserMedia, drawImage };
}

afterEach(() => {
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
});

describe("startCameraFrames", () => {
  it("asks for the front camera, small and silent, and sends a JPEG ~15 times a second while the link keeps up", async () => {
    vi.useFakeTimers();
    const { track, getUserMedia, drawImage } = fakeCamera();
    let open = true;
    let buffered = 0;
    const sent: Blob[] = [];
    const link = { isOpen: () => open, buffered: () => buffered, sendBinary: (b: Blob) => sent.push(b) > 0 };
    const frames = await startCameraFrames(link);
    expect(getUserMedia).toHaveBeenCalledWith({ video: { width: 480, height: 360, facingMode: "user" }, audio: false });
    vi.advanceTimersByTime(FRAME.everyMs * 2);
    expect([sent.length, drawImage.mock.calls.length]).toEqual([2, 2]);
    buffered = FRAME.maxBuffered + 1; // the link is behind: skip
    vi.advanceTimersByTime(FRAME.everyMs);
    open = false;
    buffered = 0;
    vi.advanceTimersByTime(FRAME.everyMs);
    expect(sent).toHaveLength(2);
    open = true;
    frames.stop();
    vi.advanceTimersByTime(FRAME.everyMs * 3);
    expect(sent).toHaveLength(2);
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it("a camera that won't play is switched off and the start fails", async () => {
    const { track } = fakeCamera();
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("no"));
    const link = { isOpen: () => true, buffered: () => 0, sendBinary: () => true };
    await expect(startCameraFrames(link)).rejects.toThrow("no");
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
