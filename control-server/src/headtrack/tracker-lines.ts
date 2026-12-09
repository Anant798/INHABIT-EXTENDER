// Pure rules for talking to the head tracker (tools/headtrack/head_track.py): how a camera frame goes in, and
// what each line it prints becomes. No I/O.
import type { HeadMessage } from "../generated/headtrack/head";
import type { HeadtrackMessage } from "../generated/headtrack/headtrack";

export const MAX_FRAME = 2_000_000; // bytes of one JPEG; bigger frames are dropped

/** A frame as the tracker reads it from its stdin: a 4-byte big-endian length, then the JPEG. */
export function encodeFrame(jpeg: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(jpeg.length);
  return Buffer.concat([len, jpeg]);
}

/** The whole lines in what has arrived so far, and the unfinished rest to keep for the next chunk. */
export function splitLines(pending: string, chunk: string): { lines: string[]; rest: string } {
  const lines = (pending + chunk).split("\n");
  const rest = lines.pop() || "";
  return { lines, rest };
}

/** What one line from the tracker tells the screens: a head position, or (when it reports an error) tracking
 *  off with the error. Null for a partial or stray line. */
export function trackerLine(line: string): { message: HeadMessage | HeadtrackMessage; error?: unknown } | null {
  try {
    const h = JSON.parse(line) as { error?: string };
    if (h.error) return { message: { type: "headtrack", on: false, error: h.error }, error: h.error };
    // The tracker's own position, passed on unchecked as before (schema/headtrack/head.schema.json describes it).
    return { message: { type: "head", ...h } as unknown as HeadMessage };
  } catch {
    return null; // a partial or stray line
  }
}
