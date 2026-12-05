import { defineConfig, devices } from "@playwright/test";

/**
 * 画面の確認（e2e/）。部屋のサーバーごと手元で動かす（wrangler dev。Durable Objects も手元で動く）。
 * 先に npm run build（または vite build）で dist を作っておくこと
 */
const PORT = 8787;

export default defineConfig({
  testDir: "e2e",
  timeout: 5 * 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 4 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // スマホの縦長（375px）で確かめる
    ...devices["iPhone 13 Mini"],
    browserName: "chromium",
    viewport: { width: 375, height: 740 },
    trace: "off",
  },
  webServer: {
    command: `npx wrangler dev --port ${PORT} --ip 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/api/rooms`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
