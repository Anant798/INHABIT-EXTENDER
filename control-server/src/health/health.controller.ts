import type { Request, Response } from "express";
import { sendJson } from "../core/http";
import type { HealthService } from "./health.service";

export function healthController(service: HealthService) {
  return {
    get: (_req: Request, res: Response): void => {
      sendJson(res, 200, service.check());
    },
  };
}
