// The voice feature's work: the transcript of some speech, the reply to a sentence, and the reply spoken. Keeps the
// dialogue memory, so the phone that was asked "which one?" can answer it. Changes the room only through its
// commands (voice → room). Plain values in and out; the speech tools, the clock and the logger are passed in, so
// tests need neither Whisper nor real time.
import { NAMES } from "../catalogue";
import { ServiceUnavailable, Unprocessable, oldReply } from "../core/errors";
import type { Logger } from "../core/logger";
import type { VoiceAnswered, VoiceIgnored } from "../generated/voice/reply";
import type { RoomCommands } from "../room";
import { addressed, describe, handle, type Pending } from "./intent/intent";

export const PENDING_TTL_MS = 60_000; // an unanswered "which one?" is forgotten after a minute
export const ENGAGED_MS = 12_000; // after a reply, follow-ups to it need no "Inhabit" or "show me"

// Offline speech in and out (speech/: ffmpeg, Whisper, Piper).
export interface Speech {
  sttAvailable(): boolean;
  transcribe(audio: Buffer): Promise<string>;
  ttsAvailable(): boolean;
  speak(text: string): Promise<Buffer>;
}

/** A sentence answered (the command, when one was carried out), or ambient speech not meant for the system. */
export type Heard = Omit<VoiceAnswered, "audio"> | VoiceIgnored;

export class VoiceService {
  // The open question of each phone (keyed by the session id it sends), with when it was asked.
  // shortcut: fine for one showroom; add auth for multi-tenant.
  private readonly dialogues = new Map<string, { pending: Pending; at: number }>();

  constructor(
    private readonly room: RoomCommands,
    private readonly speech: Speech,
    private readonly now: () => number,
    private readonly log: Logger,
  ) {}

  /** What was said in the audio. Throws ServiceUnavailable without speech-to-text, Unprocessable when it fails. */
  async transcribe(audio: Buffer): Promise<string> {
    if (!this.speech.sttAvailable()) {
      throw oldReply(new ServiceUnavailable("Speech-to-text isn't installed."), {
        error: "whisper_not_installed",
        fix: "run tools/setup.ps1",
      });
    }
    try {
      return await this.speech.transcribe(audio);
    } catch (e) {
      throw oldReply(new Unprocessable("The audio couldn't be transcribed."), {
        error: "transcription_failed",
        detail: (e as Error).message,
      });
    }
  }

  /** The reply to one sentence from a phone (`session`), carrying out its command on the room. With `ambient`
   *  (an always-on microphone) a sentence not addressed to the system is ignored: nothing changes. Within
   *  ENGAGED_MS of the last reply to this phone, a short sentence naming something in the catalogue counts. */
  respond(text: string, session: string, ambient: boolean): Heard {
    const d = this.dialogues.get(session);
    const pending = d && this.now() - d.at < PENDING_TTL_MS ? d.pending : null;
    // People talking to each other: say nothing, change nothing, show nothing.
    const engaged = !!d && this.now() - d.at < ENGAGED_MS;
    if (ambient && !addressed(text, pending, engaged)) return { transcript: text, ignored: true };
    const turn = handle(text, pending, this.room.choices());
    this.dialogues.set(session, { pending: turn.pending, at: this.now() });

    let reply = turn.reply;
    if (turn.action?.type === "set") {
      const note = this.room.set(turn.action);
      if (note) reply = `${reply} ${note}`;
    }
    if (turn.action?.type === "undo") reply = this.undo();
    return { transcript: text, reply, command: turn.action };
  }

  /** The reply spoken, as a base64 WAV; undefined without text-to-speech or when it fails (the text still goes). */
  async spoken(reply: string): Promise<string | undefined> {
    if (!this.speech.ttsAvailable()) return undefined;
    try {
      return (await this.speech.speak(reply)).toString("base64");
    } catch (e) {
      this.log.warn({ err: e }, "Text-to-speech failed");
      return undefined;
    }
  }

  /** The end of a visitor's session: every open question is forgotten. */
  forget(): void {
    this.dialogues.clear();
  }

  // Undoes the last change; returns the reply to speak.
  private undo(): string {
    const entry = this.room.undo();
    if (!entry) return "There's nothing to undo.";
    const verb = entry.category === "walltile" ? "are" : "is";
    return entry.previous === undefined
      ? `Undone. The ${NAMES[entry.category]} ${verb} back to the default.`
      : `Undone. ${describe(entry.category, entry.previous)}`;
  }
}
