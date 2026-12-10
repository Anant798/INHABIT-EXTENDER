// A stand-in for Unreal: a WebSocket client (Node's own) on the server's port, as the C++ CommandBusClient is,
// that records every message it gets. The server sends Unreal what it sends every screen, so this sees exactly
// what the room would be told.
export type Message = { type: string; [field: string]: unknown };

export interface StandInUnreal {
  /** Every message so far, oldest first. */
  messages: Message[];
  /** The first message (already got, or still to come) that `match` accepts; fails after `timeoutMs`. */
  waitFor: (match: (m: Message) => boolean, timeoutMs?: number) => Promise<Message>;
  close: () => void;
}

export async function connectUnreal(wsUrl: string): Promise<StandInUnreal> {
  const ws = new WebSocket(wsUrl);
  const messages: Message[] = [];
  const listeners = new Set<() => void>();
  // Listening from the start: the server sends its state the moment a client connects.
  ws.addEventListener("message", (e: MessageEvent<unknown>) => {
    if (typeof e.data !== "string") return; // binary frames go to head tracking, not to Unreal
    messages.push(JSON.parse(e.data) as Message);
    for (const l of listeners) l();
  });
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener("open", () => resolve(), { once: true });
    ws.addEventListener("error", () => reject(new Error(`The stand-in Unreal couldn't connect to ${wsUrl}`)), {
      once: true,
    });
  });

  const waitFor = (match: (m: Message) => boolean, timeoutMs = 5_000) =>
    new Promise<Message>((resolve, reject) => {
      const check = () => {
        const found = messages.find(match);
        if (!found) return;
        clearTimeout(timer);
        listeners.delete(check);
        resolve(found);
      };
      const timer = setTimeout(() => {
        listeners.delete(check);
        const got = messages.map((m) => JSON.stringify(m)).join("\n  ");
        reject(new Error(`The stand-in Unreal didn't get the message within ${timeoutMs} ms. It got:\n  ${got}`));
      }, timeoutMs);
      listeners.add(check);
      check();
    });

  return { messages, waitFor, close: () => ws.close() };
}
