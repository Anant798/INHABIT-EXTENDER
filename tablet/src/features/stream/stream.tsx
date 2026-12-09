// The live room: Pixel Streaming's player page through the control server (/stream/, its live connection
// /stream-ws), so the same link works on this PC and from anywhere, e.g. a TV in another city opening the tunnel's
// https link. It loads behind the intro, so the room is ready when the intro ends.
import { socketUrl } from "../../core/connection";

/** The player page's address, with the options the room needs (no player UI, sound off until asked). */
export function streamSrc(loc: Pick<Location, "protocol" | "host">): string {
  const ss = encodeURIComponent(socketUrl(loc, "/stream-ws"));
  return `/stream/?ss=${ss}&AutoConnect=true&AutoPlayVideo=true&StartVideoMuted=true&HideUI=true&MatchViewportRes=true`;
}

export function RoomStream() {
  return (
    <iframe
      id="room"
      title="inhabit room, live"
      allow="autoplay; fullscreen; xr-spatial-tracking"
      src={streamSrc(location)}
    />
  );
}
