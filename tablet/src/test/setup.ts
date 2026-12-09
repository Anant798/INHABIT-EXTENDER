// Vitest set-up for the page tests: a clean DOM after each test, and the browser parts jsdom lacks.
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// jsdom has no media playback, pointer capture or matchMedia.
Object.assign(HTMLMediaElement.prototype, {
  play: () => Promise.resolve(),
  pause: () => {},
});
Object.assign(Element.prototype, { setPointerCapture: () => {} });
Object.defineProperty(window, "matchMedia", {
  configurable: true,
  writable: true,
  value: (query: string) => ({ matches: false, media: query }) as MediaQueryList,
});
