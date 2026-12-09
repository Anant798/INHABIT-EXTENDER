// The live room: Pixel Streaming's player page through the control server (/stream/, its live connection
// /stream-ws), so the same link works on this PC and from anywhere, e.g. a TV in another city opening the tunnel's
// https link. It loads behind the intro, so the room is ready when the intro ends.
import { useEffect, useRef } from "react";
import { socketUrl } from "../../core/connection";

/** The player page's address, with the options the room needs (no player UI, sound off until asked). */
export function streamSrc(loc: Pick<Location, "protocol" | "host">): string {
  const ss = encodeURIComponent(socketUrl(loc, "/stream-ws"));
  return `/stream/?ss=${ss}&AutoConnect=true&AutoPlayVideo=true&StartVideoMuted=true&HideUI=true&MatchViewportRes=true`;
}

/** How often the picture is checked, and how many checks in a row it may stand still (30 s) before a reload. */
export const STALL_CHECK_MS = 10_000;
export const STALL_CHECKS = 3;

/**
 * Watches the picture: `readFrames` gives how many frames the video has shown (-1 when there is no video, `undefined`
 * when it can't be read, which skips that check). After STALL_CHECKS checks in a row with no new frame (the link
 * dropped and the player gave up, or the room restarted), `reload` loads the player again. Returns the function that
 * stops it.
 */
export function watchStall(readFrames: () => number | undefined, reload: () => void): () => void {
  let lastFrames = -1;
  let still = 0;
  const timer = setInterval(() => {
    const frames = readFrames();
    if (frames === undefined) return;
    still = frames === lastFrames ? still + 1 : 0;
    lastFrames = frames;
    if (still >= STALL_CHECKS) {
      still = 0;
      reload();
    }
  }, STALL_CHECK_MS);
  return () => clearInterval(timer);
}

/**
 * How many frames the player's video has shown (its page is served from this same address, so it can be looked into).
 * Frames, not the video's time: a live stream's time keeps running when no pictures come.
 */
function videoFrames(frame: HTMLIFrameElement | null): number | undefined {
  try {
    const video = frame?.contentDocument?.querySelector("video");
    return video ? video.getVideoPlaybackQuality().totalVideoFrames : -1;
  } catch {
    return undefined;
  }
}

export function RoomStream() {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(
    () =>
      watchStall(
        () => videoFrames(frame.current),
        () => {
          const f = frame.current;
          if (f) f.src = f.src; // eslint-disable-line no-self-assign -- assigning src again reloads the player
        },
      ),
    [],
  );
  return (
    <iframe
      ref={frame}
      id="room"
      title="inhabit room, live"
      allow="autoplay; fullscreen; xr-spatial-tracking"
      src={streamSrc(location)}
    />
  );
}
