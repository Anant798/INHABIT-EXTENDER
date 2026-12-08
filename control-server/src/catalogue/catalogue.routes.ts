// GET /catalogue: products, finishes and looks, for the phone and TV pages. No input, so nothing to validate.
import type { Router } from "express";
import { createRouter, notFound } from "../core/http";
import type { Catalogue } from "../generated/catalogue/catalogue";
import { catalogueController } from "./catalogue.controller";

export function catalogueRouter(catalogue: Catalogue): Router {
  const controller = catalogueController(catalogue);
  const router = createRouter();
  router.head("/catalogue", notFound); // GET only, as before Express (which would answer HEAD from the GET route)
  router.get("/catalogue", controller.get);
  return router;
}
