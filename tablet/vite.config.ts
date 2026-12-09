// Builds the TV page (tv.html) into dist/: the page itself, and its hashed JS and CSS under dist/app/. The control
// server serves dist/tv.html at /tv and dist/app/* at /app/* (control-server/src/pages/). The flat assets folder
// (videos, models, plan-core.js, plan.js, upload.js, plan.css) is not Vite's: the server serves it at /assets/, so
// the page loads those with vite-ignore and nothing is copied.
//
// npm run dev: Vite's own server with the control server (npm run dev in control-server, port 8787) behind it.
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Where `npm run dev` finds the control server. Development only; the built page uses its own host.
const CONTROL_SERVER = "http://localhost:8787";

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: "dist",
    assetsDir: "app",
    emptyOutDir: true,
    rollupOptions: { input: { tv: "tv.html" } },
  },
  server: {
    // The page's own WebSocket is at "/", so Vite's hot reload moves out of the way.
    hmr: { path: "/__vite_hmr" },
    proxy: {
      "^/$": { target: CONTROL_SERVER, ws: true },
      "/assets/": CONTROL_SERVER,
      "/catalogue": CONTROL_SERVER,
      "/floorplan": CONTROL_SERVER,
      "/stream/": CONTROL_SERVER,
      "/stream-ws": { target: CONTROL_SERVER, ws: true },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**", "src/tv/main.tsx"],
      thresholds: { lines: 96, branches: 88, functions: 87 }, // just under the first measure (97.5 / 90.4 / 89.9 %); raise, never lower
    },
  },
});
