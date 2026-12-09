// Serves the pages and their files, with the headers they always had. Range requests answer 206 (iPad Safari asks
// for one before it plays an mp4), or 416 past the end. The pages are never cached and carry their
// Content-Security-Policy; their hashed scripts and styles are cached for good (a new build has new names).
import type { Request, Response } from "express";
import { byteRange } from "./assets";
import { pagePolicy } from "./csp";
import type { AssetFile, Page, PagesService } from "./pages.service";

export type PagesController = ReturnType<typeof pagesController>;

/** What the pages answer before they're built: says what to do instead of a blank screen. */
export const NOT_BUILT = "The pages aren't built yet: run npm run build in tablet/.";

const FOREVER = "public, max-age=31536000, immutable";

export function pagesController(service: PagesService) {
  // The name is taken from the raw URL (decoded once, query dropped), as before Express: a name that isn't valid
  // percent-encoding is a 400.
  const file = (prefix: string, find: (name: string) => AssetFile | null, cache?: string) => {
    return (req: Request, res: Response): void => {
      let name: string;
      try {
        name = decodeURIComponent(req.originalUrl.slice(prefix.length).split("?")[0]);
      } catch {
        res.writeHead(400).end();
        return;
      }
      const asset = find(name);
      if (!asset) {
        res.writeHead(404).end();
        return;
      }
      const extra: Record<string, string> = cache ? { "Cache-Control": cache } : {};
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
          ...extra,
        });
        asset.read(range).pipe(res);
        return;
      }
      res.writeHead(200, {
        "Content-Type": asset.type,
        "Content-Length": asset.size,
        "Accept-Ranges": "bytes",
        ...extra,
      });
      asset.read().pipe(res);
    };
  };

  return {
    page: (page: Page) => {
      return (req: Request, res: Response): void => {
        const html = service.page(page);
        if (!html) {
          res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" }).end(NOT_BUILT);
          return;
        }
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache",
          "Content-Security-Policy": pagePolicy(page, req.headers.host),
        });
        html.pipe(res);
      };
    },

    asset: file("/assets/", (name) => service.asset(name)),
    appFile: file("/app/", (name) => service.appFile(name), FOREVER),
  };
}
