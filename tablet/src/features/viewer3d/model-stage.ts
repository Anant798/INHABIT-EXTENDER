// What the 3D viewer shows: one fitting's model in one finish. A new finish repaints the model on screen; a new model
// waits for the viewer script, then replaces the old one, unless the visitor moved on while it loaded.
import type { InhabitModelScript, ModelView } from "./model-script";

/** Which way each fitting faces in the room: WC east, basin and taps west, shower head south. */
export const FRONT: Readonly<Record<string, number>> = {
  commode: Math.PI / 2,
  washbasin: -Math.PI / 2,
  tap: -Math.PI / 2,
  showerhead: 0,
};

export function modelUrl(key: string, value: string): string {
  return `/assets/model-${key}-${value}.glb`;
}

export class ModelStage {
  private view: (ModelView & { url: string }) | null = null;
  private wanted: { url: string; finish: string } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly load: () => Promise<InhabitModelScript>,
    private readonly loading: (on: boolean) => void,
  ) {}

  /** Shows `key`'s model `value` in `finish`. */
  async show(key: string, value: string, finish: string): Promise<void> {
    const url = modelUrl(key, value);
    this.wanted = { url, finish };
    if (this.view?.url === url) return this.view.finish(finish); // same model: just the finish
    this.loading(true);
    let script: InhabitModelScript;
    try {
      script = await this.load();
    } catch {
      this.loading(false);
      return;
    }
    if (this.wanted?.url !== url) return; // closed or changed while loading
    // Checked again after the wait: a second call (the server echoing the choice) may have made it already.
    if (this.view?.url === url) return this.view.finish(this.wanted.finish);
    this.view?.dispose();
    const view = script.show(this.container, url, this.wanted.finish, {
      ceramic: key === "commode" || key === "washbasin",
      front: FRONT[key] ?? 0,
      below: key === "showerhead",
    });
    this.view = Object.assign(view, { url });
    void view.ready.finally(() => this.loading(false));
  }

  /** The arrow keys: turns the model on screen, if there is one. Returns whether it did. */
  turn(deg: number): boolean {
    if (!this.view) return false;
    this.view.turn(deg);
    return true;
  }

  close(): void {
    this.wanted = null;
    this.view?.dispose();
    this.view = null;
  }
}
