// Generated from schema/voice/reply.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The 200 answer of POST /voice: what was heard and the reply, or, for ambient speech not meant for the system (X-Listen: ambient), only what was heard. X-Listen: direct is never ignored.
 */
export type VoiceReply = VoiceAnswered | VoiceIgnored;

export interface VoiceAnswered {
  /**
   * What was heard (or the text sent).
   */
  transcript: string;
  /**
   * The reply, also shown as a caption on every screen (the voice message).
   */
  reply: string;
  /**
   * What was done; absent when the server asked a question instead (the next POST /voice answers it).
   */
  command?: VoiceSetCommand | VoiceUndoCommand;
  /**
   * The spoken reply, a base64 WAV; absent when text-to-speech isn't installed or failed.
   */
  audio?: string;
}
export interface VoiceSetCommand {
  type: "set";
  /**
   * The item (see schema/room/set.schema.json).
   */
  category: string;
  value: string;
}
export interface VoiceUndoCommand {
  type: "undo";
}
export interface VoiceIgnored {
  transcript: string;
  ignored: true;
}
