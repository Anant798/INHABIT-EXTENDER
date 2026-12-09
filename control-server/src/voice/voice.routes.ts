// The voice feature's entry point: POST /voice. The body is read whole (10 MB at most), then checked: JSON text
// against schema/voice/request.schema.json, anything else as audio. Errors keep the replies the pages read before
// the refactor ({"error": ...}, schema/voice/error.schema.json), answered by this router's own error handler.
import type { RequestHandler, Router } from "express";
import { BadRequest, errorHandler, oldReply } from "../core/errors";
import { createRouter, rawBody } from "../core/http";
import type { Logger } from "../core/logger";
import { SchemaError, schemaCheck } from "../core/validate";
import type { VoiceRequest } from "../generated/voice/request";
import type { VoiceController } from "./voice.controller";

// req.body (a Buffer) becomes a checked VoiceRequest when the Content-Type says JSON; otherwise it stays audio.
function voiceBody(check: (data: unknown) => VoiceRequest): RequestHandler {
  return (req, _res, next) => {
    const body = req.body as Buffer;
    if (!(req.headers["content-type"] || "").includes("application/json")) {
      if (!body.length) throw oldReply(new BadRequest("The audio is empty."), { error: "empty_audio" });
      return next();
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.toString("utf8"));
    } catch {
      throw oldReply(new BadRequest("The body isn't JSON."), { error: "bad_json" });
    }
    try {
      req.body = check(parsed);
    } catch (e) {
      if (!(e instanceof SchemaError)) throw e;
      throw oldReply(new BadRequest("The body needs a text.", e.problems), { error: "text_required" });
    }
    next();
  };
}

export function voiceRouter(controller: VoiceController, log: Logger): Router {
  const router = createRouter();
  router.post(
    "/voice",
    rawBody({ tooLarge: { error: "too_large" } }),
    voiceBody(schemaCheck<VoiceRequest>("voice/request.schema.json", "a voice request")),
    controller.post,
  );
  router.use(errorHandler(log, { what: "Voice request failed", internal: { error: "internal" } }));
  return router;
}
