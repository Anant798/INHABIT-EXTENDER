// The files the pages are made of: the phone page, the TV page (built by Vite into tablet/dist), the TV page's
// hashed scripts and styles (tablet/dist/app) and the flat assets folder (videos, models, the plan's code and
// geometry). The folders are passed in (app.ts), so tests use folders of their own.
import * as fs from "fs";
import * as path from "path";
import type { Readable } from "stream";
import { assetType, type ByteRange } from "./assets";

export type Page = "phone" | "tv";

export interface PagesDirs {
  /** The phone page (index.html), not built yet. */
  phone: string;
  /** Vite's output: tv.html and app/. */
  built: string;
  /** The flat assets folder, served at /assets/. */
  assets: string;
}

export interface AssetFile {
  type: string;
  size: number;
  /** The file's bytes, or only `range`'s. */
  read(range?: ByteRange): Readable;
}

export class PagesService {
  private readonly files: Record<Page, string>;

  constructor(private readonly dirs: PagesDirs) {
    this.files = {
      phone: path.join(dirs.phone, "index.html"),
      tv: path.join(dirs.built, "tv.html"), // the showroom screen: intro, then the room
    };
  }

  /** The page's HTML, or null when it isn't there (the TV page before `npm run build` in tablet/). */
  page(page: Page): Readable | null {
    if (!fs.existsSync(this.files[page])) return null;
    return fs.createReadStream(this.files[page]);
  }

  /** Whether the TV page has been built (app.ts says so at start-up when it hasn't). */
  built(): boolean {
    return fs.existsSync(this.files.tv);
  }

  /** An asset by its file name, or null when it may not be served or doesn't exist. */
  asset(name: string): AssetFile | null {
    return fileIn(this.dirs.assets, name);
  }

  /** One of the built page's hashed scripts or styles, by its file name, or null. */
  appFile(name: string): AssetFile | null {
    return fileIn(path.join(this.dirs.built, "app"), name);
  }
}

function fileIn(dir: string, name: string): AssetFile | null {
  const type = assetType(name);
  if (!type) return null;
  const file = path.join(dir, name);
  let size: number;
  try {
    size = fs.statSync(file).size;
  } catch {
    return null;
  }
  return {
    type,
    size,
    read: (range) => fs.createReadStream(file, range ? { start: range.start, end: range.end } : {}),
  };
}
