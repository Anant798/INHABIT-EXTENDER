// The stream server (Pixel Streaming's player page and signalling, on this PC; its port comes from config via
// app.ts). It is asked for a page, or a socket is opened to it for a WebSocket; the controller passes the bytes.
import * as http from "http";
import * as net from "net";
import { STREAM_HOST, upgradeRequest, upstreamHeaders, upstreamPath } from "./upstream";

export class StreamUpstream {
  constructor(private readonly port: number) {}

  /** GET what was asked for under /stream. `onError` when the stream server can't be reached (or fails later). */
  get(
    url: string,
    headers: http.IncomingHttpHeaders,
    onResponse: (r: http.IncomingMessage) => void,
    onError: () => void,
  ): void {
    const up = http.request(
      {
        host: STREAM_HOST,
        port: this.port,
        method: "GET",
        path: upstreamPath(url),
        headers: upstreamHeaders(headers, this.port),
      },
      onResponse,
    );
    up.on("error", onError);
    up.end();
  }

  /** A socket to the stream server that has been sent the same upgrade request (and its first bytes); `onOpen`
   *  once that is done, after which bytes only pass both ways. Errors are the caller's to handle. */
  connect(rawHeaders: readonly string[], head: Buffer, onOpen: (up: net.Socket) => void): net.Socket {
    const up = net.connect(this.port, STREAM_HOST, () => {
      up.write(upgradeRequest(rawHeaders, this.port));
      if (head.length) up.write(head);
      onOpen(up);
    });
    return up;
  }
}
