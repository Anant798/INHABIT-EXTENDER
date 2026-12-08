// GET /health (and HEAD, for watchdogs that only want the status): the process is up. No input.
import type { Router } from "express";
import { createRouter } from "../core/http";
import { healthController } from "./health.controller";
import type { HealthService } from "./health.service";

export function healthRouter(service: HealthService): Router {
  const controller = healthController(service);
  const router = createRouter();
  router.get("/health", controller.get);
  return router;
}
