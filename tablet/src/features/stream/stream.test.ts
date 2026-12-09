import { expect, it } from "vitest";
import { streamSrc } from ".";

it("streamSrc: the player page through this host, its signalling on wss when the page is https", () => {
  expect(streamSrc({ protocol: "https:", host: "x.trycloudflare.com" })).toBe(
    "/stream/?ss=wss%3A%2F%2Fx.trycloudflare.com%2Fstream-ws&AutoConnect=true&AutoPlayVideo=true&StartVideoMuted=true&HideUI=true&MatchViewportRes=true",
  );
  expect(streamSrc({ protocol: "http:", host: "localhost:8787" })).toMatch(
    /^\/stream\/\?ss=ws%3A%2F%2Flocalhost%3A8787/,
  );
});
