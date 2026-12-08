// Generated from schema/voice/error.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The error replies of POST /voice, kept from before the refactor (the pages read them; newer routes use common/error.schema.json). 400 bad_json, text_required, empty_audio; 413 too_large; 422 transcription_failed; 503 whisper_not_installed; 500 internal.
 */
export interface VoiceError {
  error:
    | "bad_json"
    | "text_required"
    | "empty_audio"
    | "too_large"
    | "transcription_failed"
    | "whisper_not_installed"
    | "internal";
  /**
   * transcription_failed: why the speech tools failed.
   */
  detail?: string;
  /**
   * whisper_not_installed: what to run.
   */
  fix?: string;
}
