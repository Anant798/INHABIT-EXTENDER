// The voice feature: the phone's microphone, typed requests, captions and spoken replies.
export { VoiceBar, newSession, type VoiceOptions } from "./voice";
export { Microphone, browserMicDeps, type MicDeps, type MicState } from "./microphone";
export { ReplyPlayer } from "./reply-player";
export {
  SpeechDetector,
  PRE_ROLL_MS,
  START_MS,
  END_SILENCE_MS,
  MIN_SPEECH_MS,
  MAX_SPEECH_MS,
  type Heard,
} from "./detector";
export { toWav, WAV_RATE } from "./wav";
