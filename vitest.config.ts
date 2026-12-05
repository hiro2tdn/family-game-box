import { defineConfig } from "vitest/config";

// ルールなどのテスト（tests/*.test.ts）。画面の確認（e2e/）は Playwright で別に動かす
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // games.test.ts は100個のゲームを CPU どうしで最後まで遊ぶので、時間に余裕をもたせる
    testTimeout: 60_000,
  },
});
