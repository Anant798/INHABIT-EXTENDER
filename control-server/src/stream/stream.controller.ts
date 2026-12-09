// Passes the room's picture through this server, so the one link that reaches the phone page also reaches the
// room from anywhere: /stream/... is Pixel Streaming's player page, /stream-ws its signalling WebSocket. The
// video itself goes peer to peer (WebRTC, public STUN relays set in tools/stream-peer-options.json).
import type { IncomingMessage } from "http";
import type { Duplex } from "stream";
import type { Request, Response } from "express";
import type { StreamUpstream } from "./stream.service";

export type StreamController = ReturnType<typeof streamController>;

export const NOT_STREAMING = "The 3D room isn't streaming yet.";

export function streamController(upstream: StreamUpstream) {
  return {
    // The stream server's answer as it is (status, headers, body); 502 when it isn't running.
    get: (req: Request, res: Response): void => {
      upstream.get(
        req.originalUrl,
        req.headers,
        (r) => {
          res.writeHead(r.statusCode || 502, r.headers);
          r.pipe(res);
        },
        () => {
          if (!res.headersSent) res.writeHead(502).end(NOT_STREAMING);
        },
      );
    },

    // The WebSocket upgrade is passed on whole; from then on both sides just pass bytes. Either side failing
    // closes both.
    onUpgrade: (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
      const up = upstream.connect(req.rawHeaders, head, () => socket.pipe(up).pipe(socket));
      const close = () => {
        up.destroy();
        socket.destroy();
      };
      up.on("error", close);
      socket.on("error", close);
    },
  };
}
