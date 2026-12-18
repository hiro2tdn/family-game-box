import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { shard } from "./e2e/shard";

/**
 * 画面の確認（e2e/）。部屋のサーバーごと手元で動かす（wrangler dev。Durable Objects も手元で動く）。
 * 先に npm run build（または vite build）で dist を作っておくこと
 */
const PORT = 8787;
// 回ごとの印（テストごとの部屋コードを、前の回と重ならないようにする。e2e/helpers.ts の newRoomCode）。
// 設定はテストを動かす各プロセスでも読まれるので、最初に決めた値を引き継ぐ
process.env.E2E_RUN ??= String(Date.now());
// Claude の作業環境には、Playwright の版と合わないブラウザが入っていることがある。そのときはそれを使う（CI では使わない）
const PRESET_CHROMIUM = "/opt/pw-browsers/chromium";
const executablePath = !process.env.CI && existsSync(PRESET_CHROMIUM) ? PRESET_CHROMIUM : undefined;

export default defineConfig({
  testDir: "e2e",
  // CI でジョブを分けるとき（e2e/shard.ts）：最後のジョブは sizes.spec.ts 以外、ほかは sizes.spec.ts だけ
  ...(shard && (shard.current === shard.total ? { testIgnore: "**/sizes.spec.ts" } : { testMatch: "**/sizes.spec.ts" })),
  timeout: 5 * 60_000,
  fullyParallel: true,
  // ほとんどがブラウザの動きを待つ時間なので、CPU の数より多く同時に動かしても速くなる
  workers: process.env.CI ? 4 : 6,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // スマホの縦長（375px）で確かめる
    ...devices["iPhone 13 Mini"],
    browserName: "chromium",
    viewport: { width: 375, height: 740 },
    trace: "off",
    launchOptions: { executablePath },
  },
  webServer: {
    command: `npx wrangler dev --port ${PORT} --ip 127.0.0.1 --var E2E:1`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
