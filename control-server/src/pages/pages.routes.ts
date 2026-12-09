// The pages' entry points: the phone page (/ or /index.html), the TV page (/tv or /tv.html), the TV page's built
// scripts and styles (/app/<file>) and the assets (/assets/<file>). GET only, as before Express (which would answer
// HEAD from a GET route). No input to validate beyond the file's name, which the service checks.
import type { Router } from "express";
import { createRouter, notFound } from "../core/http";
import type { PagesController } from "./pages.controller";

// Patterns, not "/assets/*name": the controller decodes the raw name itself, so a bad escape is its 400, not the
// router's.
const ASSET = /^\/assets\//;
const APP = /^\/app\//;

export function pagesRouter(controller: PagesController): Router {
  const router = createRouter();
  for (const [url, page] of [
    ["/", "phone"],
    ["/index.html", "phone"],
    ["/tv", "tv"],
    ["/tv.html", "tv"],
  ] as const) {
    router.head(url, notFound);
    router.get(url, controller.page(page));
  }
  router.head(ASSET, notFound);
  router.get(ASSET, controller.asset);
  router.head(APP, notFound);
  router.get(APP, controller.appFile);
  return router;
}
