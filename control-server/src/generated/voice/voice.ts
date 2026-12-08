// Generated from schema/voice/voice.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From the server, to every client: the caption after every spoken request that was acted on or answered. Also sent with an empty transcript when a phone tap triggered the pairing rule, to say why (room/).
 */
export interface VoiceMessage {
  type: "voice";
  /**
   * What was heard; empty for the pairing rule's note.
   */
  transcript: string;
  reply: string;
}
