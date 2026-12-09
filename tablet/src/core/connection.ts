// The page's one link to the control server: a WebSocket on the page's own host (the same link works on the
// room's PC and through the tunnel), reconnecting 1.5 s after it drops. Only core/ talks to the network.
import { parseServerMessage, type ClientMessage, type ServerMessage } from "./messages";

export const RECONNECT_MS = 1500;

/** The parts of the browser the connection uses, so tests can give their own. */
export interface ConnectionDeps {
  url: string;
  createSocket(url: string): WebSocket;
  setTimeout(fn: () => void, ms: number): unknown;
}

/** ws:// or wss:// to the page's own host, as the page was loaded over http or https. */
export function socketUrl(loc: Pick<Location, "protocol" | "host">, path = ""): string {
  return `${loc.protocol === "https:" ? "wss" : "ws"}://${loc.host}${path}`;
}

export class Connection {
  private socket: WebSocket | null = null;
  private readonly listeners = new Set<(msg: ServerMessage) => void>();
  private readonly statusListeners = new Set<(open: boolean) => void>();

  constructor(private readonly deps: ConnectionDeps) {}

  /** Opens the link; from then on it reconnects by itself. */
  start(): void {
    const socket = this.deps.createSocket(this.deps.url);
    this.socket = socket;
    socket.onopen = () => {
      for (const listener of this.statusListeners) listener(true);
    };
    socket.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data !== "string") return;
      const msg = parseServerMessage(ev.data);
      if (msg) for (const listener of this.listeners) listener(msg);
    };
    socket.onclose = () => {
      for (const listener of this.statusListeners) listener(false);
      this.deps.setTimeout(() => this.start(), RECONNECT_MS);
    };
  }

  /** Called for every message the page reads, in the order they arrive. Returns the unsubscribe. */
  subscribe(listener: (msg: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Called with true each time the link opens and false each time it drops (the phone's status). Returns the
   * unsubscribe. */
  onStatus(listener: (open: boolean) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  isOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  /** Bytes queued and not yet sent (the camera frames back off while the link is slow). */
  buffered(): number {
    return this.socket?.bufferedAmount ?? 0;
  }

  /** Sends when the link is open; returns whether it did. Nothing is queued for later. */
  send(msg: ClientMessage): boolean {
    if (!this.isOpen()) return false;
    this.socket?.send(JSON.stringify(msg));
    return true;
  }

  /** A binary frame (a camera picture), when the link is open. */
  sendBinary(data: Blob): boolean {
    if (!this.isOpen()) return false;
    this.socket?.send(data);
    return true;
  }
}

/** The connection a page uses in the browser. */
export function browserConnection(): Connection {
  return new Connection({
    url: socketUrl(location),
    createSocket: (url) => new WebSocket(url),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  });
}
