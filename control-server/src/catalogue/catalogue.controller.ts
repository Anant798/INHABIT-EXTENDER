// Answers the catalogue's routes from the catalogue it is given (app.ts passes the loaded one).
import type { Request, Response } from "express";
import { sendJson } from "../core/http";
import type { Catalogue } from "../generated/catalogue/catalogue";

export function catalogueController(catalogue: Catalogue) {
  return {
    // The whole catalogue, as the pages read it today (catalogue.json as written).
    get: (_req: Request, res: Response): void => {
      sendJson(res, 200, catalogue);
    },
  };
}
