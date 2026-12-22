/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { execFileSync } from "node:child_process";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serves the app under /<repo>/; the deploy workflow sets BASE_PATH.
const base = process.env.BASE_PATH ?? "/";

// This build's number (commits on main), commit and date: shown in the app and written to
// version.json, which a running app reads to name an update that is on its way.
// APP_BUILD_N overrides the number (used to rehearse an update locally).
function buildInfo(): { n: number; sha: string; date: string } {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    return { n: Number(process.env.APP_BUILD_N) || Number(git("rev-list", "--count", "HEAD")), sha: git("rev-parse", "--short", "HEAD"), date: git("log", "-1", "--format=%cI") };
  } catch {
    return { n: Number(process.env.APP_BUILD_N) || 0, sha: "dev", date: new Date().toISOString() };
  }
}
const build = buildInfo();

const versionFile = (): Plugin => ({
  name: "version-file",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify(build) });
  },
});

export default defineConfig({
  base,
  define: { __APP_BUILD__: JSON.stringify(build) },
  plugins: [
    react(),
    tailwindcss(),
    versionFile(),
    VitePWA({
      // "prompt": a new version downloads in the background and then waits. The app's updater
      // (src/pwa/updater.ts) switches to it on a tap or on a fresh open, never mid-lesson.
      registerType: "prompt",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Opening Quest",
        short_name: "Openings",
        description: "Learn chess openings by playing them, with a coach that explains every move.",
        display: "standalone",
        orientation: "any",
        background_color: "#0f172a",
        theme_color: "#0f172a",
        start_url: base,
        scope: base,
        icons: [{ src: "favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
      },
      workbox: {
        // Everything the app needs offline: code, engine, opening data, art and voice.
        globPatterns: ["**/*.{js,css,html,svg,wasm,json,webp,png,m4a,mp3,txt}"],
        // Always fetched fresh: it names the newest version, not the one saved on the device.
        globIgnores: ["version.json"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // The real-engine tests spawn Stockfish; give them room.
    testTimeout: 30_000,
  },
});
