// The head tracker as a child process: tools/headtrack/head_track.py on the configured Python. Frames go to its
// stdin; it prints one JSON line per head position. headtrack.service.ts gets this as a LaunchTracker, so its
// tests run without Python.
import { spawn } from "child_process";
import * as path from "path";
import { splitLines } from "./tracker-lines";

export interface TrackerEvents {
  /** One whole line the tracker printed. */
  line: (text: string) => void;
  /** Its stdin can take frames again. */
  drain: () => void;
  exit: () => void;
  /** It couldn't be started. */
  error: (err: Error) => void;
}

export interface Tracker {
  /** Writes to its stdin; false when the pipe is full (wait for drain). */
  write(data: Buffer): boolean;
  kill(): void;
}

export type LaunchTracker = (events: TrackerEvents) => Tracker;

export function launchTracker(python: string, toolsDir: string): LaunchTracker {
  return (events) => {
    const p = spawn(python, ["-W", "ignore", "-u", path.join(toolsDir, "headtrack", "head_track.py")], {
      windowsHide: true,
    });
    p.stdin.on("drain", events.drain);
    p.stdin.on("error", () => {}); // the tracker closed: its exit resets everyone
    let rest = "";
    p.stdout.on("data", (d: Buffer) => {
      const split = splitLines(rest, d.toString());
      rest = split.rest;
      for (const l of split.lines) events.line(l);
    });
    p.on("exit", events.exit);
    p.on("error", events.error);
    return { write: (data) => p.stdin.write(data), kill: () => void p.kill() };
  };
}
