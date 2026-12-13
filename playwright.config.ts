import { defineConfig, devices } from "@playwright/test";

// Real engine, real board taps, iPad sizes. WebKit needs system libraries
// (`sudo npx playwright install-deps`); until then Chromium with iPad
// emulation stands in.
// PW_PORT lets parallel checkouts (git worktrees) run e2e without sharing a dev server.
const PORT = Number(process.env.PW_PORT ?? 5191);

export default defineConfig({
  testDir: "e2e",
  timeout: 6 * 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}/`, trace: "retain-on-failure" },
  webServer: { command: `npx vite --port ${PORT} --strictPort --host 127.0.0.1`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: true },
  projects: [
    { name: "ipad-landscape", use: { ...devices["iPad (gen 7) landscape"], browserName: "chromium" } },
    { name: "ipad-portrait", use: { ...devices["iPad (gen 7)"], browserName: "chromium" } },
  ],
});
