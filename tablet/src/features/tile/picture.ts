// The tile's picture on the phone: made smaller before it is sent (Unreal repeats it across the walls, so 1024 px on
// its long side is sharp at tile size and light to send), and the tile height its shape suggests.

/** The longest side the picture is sent at, px. */
export const MAX_SIDE = 1024;

/** The size to send a `width` x `height` picture at: no side over `max`, the same shape, never made bigger. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** The tile height (mm, to 10) for a tile `widthMm` wide with the picture's own shape: where the visitor starts
 *  from. */
export function startHeight(widthMm: number, width: number, height: number): number {
  return Math.round((widthMm * height) / width / 10) * 10;
}

/** A picture ready to send (a JPEG at most MAX_SIDE on its long side) and the size it came at. */
export interface Shrunk {
  picture: Blob;
  width: number;
  height: number;
}

export type Shrink = (file: File) => Promise<Shrunk>;

/** The browser's way: decode, draw smaller on a canvas, a JPEG at 0.92. Rejects when the file isn't a picture. */
export const shrinkInBrowser: Shrink = async (file) => {
  const bitmap = await createImageBitmap(file);
  const size = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
  const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  if (!picture) throw new Error("The picture couldn't be made smaller.");
  return { picture, width: bitmap.width, height: bitmap.height };
};
