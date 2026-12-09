// Builds the two pages into dist/: the phone page (index.html) and the TV page (tv.html), and their hashed JS and CSS
// under dist/app/. The control server serves dist/index.html at /, dist/tv.html at /tv and dist/app/* at /app/*
// (control-server/src/pages/). The flat assets folder (videos, models, model3d.js, plan-core.js, plan.js, upload.js,
// plan.css) is not Vite's: the server serves it at /assets/, so the pages load those with vite-ignore (or at run
// time) and nothing is copied.
//
// npm run dev: Vite's own server with the control server (npm run dev in control-server, port 8787) behind it: the
// phone page at /, the TV page at /tv.html.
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
    rollupOptions: {
      input: { phone: "index.html", tv: "tv.html" },
      // What both pages use (React, core/, the shared features) in a file of its own, named for what it is.
      output: { chunkFileNames: "app/shared-[hash].js" },
    },
  },
  server: {
    // The page's own WebSocket is at "/", so Vite's hot reload moves out of the way.
    hmr: { path: "/__vite_hmr" },
    proxy: {
      // The pages' WebSocket is at "/"; the phone page there is Vite's own.
      "^/$": {
        target: CONTROL_SERVER,
        ws: true,
        bypass: (req: { headers: { upgrade?: string } }) => (req.headers.upgrade ? undefined : "/index.html"),
      },
      "/assets/": CONTROL_SERVER,
      "/catalogue": CONTROL_SERVER,
      "/floorplan": CONTROL_SERVER,
      "/voice": CONTROL_SERVER,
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
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**", "src/tv/main.tsx", "src/phone/main.tsx"],
      thresholds: { lines: 97, branches: 90, functions: 92 }, // just under phase 12's measure (98.4 / 91.0 / 93.1 %); raise, never lower
    },
  },
});
