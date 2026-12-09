// Runs POST /voice: the sentence (from the text or the audio) goes to the service, the reply is shown on every
// screen as a caption and answered to the phone, spoken. Listens to the room: end-session forgets open questions.
import type { Request, Response } from "express";
import { sendJson } from "../core/http";
import type { WsHub } from "../core/ws-hub";
import type { VoiceReply } from "../generated/voice/reply";
import type { VoiceRequest } from "../generated/voice/request";
import type { VoiceMessage } from "../generated/voice/voice";
import type { VoiceService } from "./voice.service";

export type VoiceController = ReturnType<typeof voiceController>;

export const MAX_TEXT = 500; // characters of a text request used; a spoken sentence is far shorter

export function voiceController(service: VoiceService, hub: Pick<WsHub, "broadcast">) {
  return {
    // The body was checked by the route: audio (a Buffer, not empty) or a text request.
    post: async (req: Request, res: Response): Promise<void> => {
      const body = req.body as Buffer | VoiceRequest;
      let session = String(req.headers["x-session"] || "showroom");
      // Always-on mic: only requests to the system act. "direct" (the visitor tapped the mic): the sentence is for the
      // system, so it is answered like a typed one.
      const ambient = req.headers["x-listen"] === "ambient";
      let text: string;
      if (Buffer.isBuffer(body)) text = await service.transcribe(body);
      else {
        text = body.text.slice(0, MAX_TEXT);
        if (typeof body.session === "string") session = body.session;
      }

      const heard = service.respond(text, session, ambient);
      if ("ignored" in heard) return sendJson(res, 200, heard satisfies VoiceReply);
      hub.broadcast({ type: "voice", transcript: text, reply: heard.reply } satisfies VoiceMessage);
      const audio = await service.spoken(heard.reply);
      sendJson(res, 200, { transcript: text, reply: heard.reply, command: heard.command, audio } satisfies VoiceReply);
    },

    // Room events.
    onSessionEnded: (): void => {
      service.forget();
    },
  };
}
