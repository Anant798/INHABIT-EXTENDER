// Answers the catalogue's routes from the catalogue and designs it is given (app.ts passes the loaded ones).
import type { Request, Response } from "express";
import { sendJson } from "../core/http";
import type { Catalogue } from "../generated/catalogue/catalogue";
import type { Mockups } from "../generated/catalogue/mockups";

export function catalogueController(catalogue: Catalogue, mockups: Mockups) {
  return {
    // The whole catalogue, as the pages read it today (catalogue.json as written).
    get: (_req: Request, res: Response): void => {
      sendJson(res, 200, catalogue);
    },
    // The ready-made designs (mockups.json as written), for the phone's Mockups card.
    mockups: (_req: Request, res: Response): void => {
      sendJson(res, 200, mockups);
    },
  };
}
