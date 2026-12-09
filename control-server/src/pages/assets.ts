// Pure rules for the pages' assets: which file names may be served, as what type, and which bytes a Range
// header asks for.
import * as path from "path";

// Known extensions only. Anything else is a 404, so source files next to the assets can never be read.
export const ASSET_TYPES: Readonly<Record<string, string>> = {
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", // plan.json: the floor plan geometry (blender/export_room.py)
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".glb": "model/gltf-binary", // the fittings in 3D (blender/export_models.py)
};

// The Content-Type for a file name in the flat assets folder, or null when it may not be served: an unknown
// extension, a path (a / or \ anywhere, so "../x" can't escape) or a hidden file.
export function assetType(name: string): string | null {
  const ext = path.extname(name).toLowerCase();
  const type = Object.hasOwn(ASSET_TYPES, ext) ? ASSET_TYPES[ext] : undefined;
  if (!type || /[\\/]/.test(name) || name.startsWith(".")) return null;
  return type;
}

export interface ByteRange {
  start: number;
  /** Inclusive. */
  end: number;
}

// The bytes a Range header asks for in a file of `size` bytes: null for the whole file (no header, or one this
// doesn't understand), "unsatisfiable" for a range past the end (416). One range only, which is what iPad
// Safari sends before it will play an mp4.
export function byteRange(header: string | undefined, size: number): ByteRange | "unsatisfiable" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!m || !(m[1] || m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])); // "bytes=-500" = the last 500
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end || start >= size) return "unsatisfiable";
  return { start, end };
}
