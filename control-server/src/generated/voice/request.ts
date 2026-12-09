// Generated from schema/voice/request.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The JSON body of POST /voice (Content-Type: application/json): a sentence as text instead of audio, for testing. Only the first 500 characters of the text are used. Any other body is audio. session, when it is a string, says which phone is talking (it overrides the X-Session header); anything else there is ignored, as are extra fields. Headers (for audio and text alike): X-Session says which phone is talking; X-Listen: ambient (always-on microphone: acted on only if addressed to the system) or X-Listen: direct (the visitor tapped the mic: answered like a typed request). Without X-Listen the sentence is answered.
 */
export interface VoiceRequest {
  /**
   * What the visitor said.
   */
  text: string;
  session?: unknown;
}
