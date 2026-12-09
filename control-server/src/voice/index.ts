// The voice feature's front door: what main.ts and app.ts may use. Import "../voice", never a file inside this
// folder (rules §4.1).
export * as speech from "./speech/speech";
export { VoiceService, PENDING_TTL_MS, ENGAGED_MS, type Speech } from "./voice.service";
export { voiceController, type VoiceController } from "./voice.controller";
export { voiceRouter } from "./voice.routes";
