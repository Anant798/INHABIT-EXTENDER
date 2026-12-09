// Runs POST /floorplan: the drawing (checked and read by the route) goes to the service; the room comes back to
// the phone (200), or why it couldn't be read (422).
import type { Request, Response } from "express";
import { sendJson } from "../core/http";
import { isUnread, type FloorplanService } from "./floorplan.service";
import { planExtension } from "./plan-types";

export type FloorplanController = ReturnType<typeof floorplanController>;

export function floorplanController(service: FloorplanService) {
  return {
    // The route has checked the type and read the body (a Buffer).
    post: async (req: Request, res: Response): Promise<void> => {
      const out = await service.readPlan(req.body as Buffer, planExtension(req.headers["content-type"])!);
      sendJson(res, isUnread(out) ? 422 : 200, out);
    },
  };
}
