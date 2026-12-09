// The files the pages are made of: the phone page, the TV page and their flat assets folder (videos, models,
// the plan's code and geometry). Both folders are passed in (app.ts), so tests use a folder of their own.
import * as fs from "fs";
import * as path from "path";
import type { Readable } from "stream";
import { assetType, type ByteRange } from "./assets";

export type Page = "phone" | "tv";

const PAGE_FILES: Record<Page, string> = {
  phone: "index.html",
  tv: "tv.html", // the showroom screen: intro, then the room
};

export interface AssetFile {
  type: string;
  size: number;
  /** The file's bytes, or only `range`'s. */
  read(range?: ByteRange): Readable;
}

export class PagesService {
  constructor(private readonly dirs: { pages: string; assets: string }) {}

  page(page: Page): Readable {
    return fs.createReadStream(path.join(this.dirs.pages, PAGE_FILES[page]));
  }

  /** An asset by its file name, or null when it may not be served or doesn't exist. */
  asset(name: string): AssetFile | null {
    const type = assetType(name);
    if (!type) return null;
    const file = path.join(this.dirs.assets, name);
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
}
