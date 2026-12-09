// Serves the pages and their assets, with the headers they always had. Range requests answer 206 (iPad Safari
// asks for one before it plays an mp4), or 416 past the end.
import type { Request, Response } from "express";
import { byteRange } from "./assets";
import type { Page, PagesService } from "./pages.service";

export type PagesController = ReturnType<typeof pagesController>;

const ASSETS_PREFIX = "/assets/";

export function pagesController(service: PagesService) {
  return {
    page: (page: Page) => {
      return (_req: Request, res: Response): void => {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        service.page(page).pipe(res);
      };
    },

    // The name is taken from the raw URL (decoded once, query dropped), as before Express: a name that isn't
    // valid percent-encoding is a 400.
    asset: (req: Request, res: Response): void => {
      let name: string;
      try {
        name = decodeURIComponent(req.originalUrl.slice(ASSETS_PREFIX.length).split("?")[0]);
      } catch {
        res.writeHead(400).end();
        return;
      }
      const asset = service.asset(name);
      if (!asset) {
        res.writeHead(404).end();
        return;
      }
      const range = byteRange(req.headers.range, asset.size);
      if (range === "unsatisfiable") {
        res.writeHead(416, { "Content-Range": `bytes */${asset.size}` }).end();
        return;
      }
      if (range) {
        res.writeHead(206, {
          "Content-Type": asset.type,
          "Content-Length": range.end - range.start + 1,
          "Content-Range": `bytes ${range.start}-${range.end}/${asset.size}`,
          "Accept-Ranges": "bytes",
        });
        asset.read(range).pipe(res);
        return;
      }
      res.writeHead(200, { "Content-Type": asset.type, "Content-Length": asset.size, "Accept-Ranges": "bytes" });
      asset.read().pipe(res);
    },
  };
}
