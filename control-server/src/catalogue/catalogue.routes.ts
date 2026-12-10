// GET /catalogue: products, finishes and looks, for the phone and TV pages; GET /mockups: the ready-made designs, for
// the phone's Mockups card. No input, so nothing to validate.
import type { Router } from "express";
import { createRouter, notFound } from "../core/http";
import type { Catalogue } from "../generated/catalogue/catalogue";
import type { Mockups } from "../generated/catalogue/mockups";
import { catalogueController } from "./catalogue.controller";

export function catalogueRouter(catalogue: Catalogue, mockups: Mockups): Router {
  const controller = catalogueController(catalogue, mockups);
  const router = createRouter();
  router.head("/catalogue", notFound); // GET only, as before Express (which would answer HEAD from the GET route)
  router.get("/catalogue", controller.get);
  router.head("/mockups", notFound);
  router.get("/mockups", controller.mockups);
  return router;
}
