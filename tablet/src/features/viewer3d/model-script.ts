// The 3D viewer is three.js in the generated /assets/model3d.js (from tools/viewer3d/; never edited by hand). It is
// big, so it loads the first time a fitting is opened, not with the page. This is its typed front.

/** One model on screen: InhabitModel.show()'s answer. */
export interface ModelView {
  /** Settles when the model has loaded (or failed to). */
  ready: Promise<unknown>;
  /** Paints the model in another finish (a finish category's value, e.g. "Brass"), and its separate lid, if it has
   *  one, in `lid` (default: the same finish). */
  finish(name: string, lid?: string): void;
  /** Turns it by `deg` (the arrow keys). */
  turn(deg: number): void;
  /** Takes it off screen and frees the GPU's memory. */
  dispose(): void;
}

export interface ShowOptions {
  /** China (commode, washbasin): the finish paints only the metal parts. */
  ceramic: boolean;
  /** Which way the fitting faces in the room, in radians (its 3D model keeps that). */
  front: number;
  /** Seen from below (the shower head hangs above the visitor). */
  below: boolean;
  /** The finish of a separate lid (commodes D and E); a model without one ignores it. */
  lid: string;
}

export interface InhabitModelScript {
  show(container: HTMLElement, url: string, finish: string, opts: ShowOptions): ModelView;
}

declare global {
  interface Window {
    InhabitModel?: InhabitModelScript;
  }
}

export const MODEL_SCRIPT = "/assets/model3d.js";

let loading: Promise<InhabitModelScript> | null = null;

/** Loads model3d.js once; a failed load stays failed (as the old page: the viewer shows no model until reload). */
export function loadModelScript(): Promise<InhabitModelScript> {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = MODEL_SCRIPT;
    s.onload = () => (window.InhabitModel ? resolve(window.InhabitModel) : reject(new Error("no InhabitModel")));
    s.onerror = () => reject(new Error(`${MODEL_SCRIPT} didn't load`));
    document.head.appendChild(s);
  });
  return loading;
}
