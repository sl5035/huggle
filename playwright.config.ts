import { defineConfig } from "@playwright/test"

const PORT = 5199

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // One page at a time, so the frame-rate test measures the app alone on the GPU.
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // The installed Google Chrome draws WebGL on the Mac's GPU; Playwright's own build may fall back to software.
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2
  },
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false
  }
})
