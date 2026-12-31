import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

/** 時間のかかるファイル。この順で最初に始める（ふつうはファイルの大きい順なので、重いものが最後に残って遅くなる） */
const SLOW = ["games-1", "games-2", "village", "reversi", "views"];

class SlowFirst extends BaseSequencer {
  async sort(files: TestSpecification[]) {
    const sorted = await super.sort(files);
    const first = SLOW.flatMap((name) => sorted.filter((f) => f.moduleId.endsWith(`/${name}.test.ts`)));
    return [...first, ...sorted.filter((f) => !first.includes(f))];
  }
}

// ルールなどのテスト（tests/*.test.ts）。画面の確認（e2e/）は Playwright で別に動かす
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // テストの前に、実行役どうしのやりとりに順番をゆずる（tests/setup.ts）
    setupFiles: ["tests/setup.ts"],
    sequence: { sequencer: SlowFirst },
    // all-games.ts は全部のゲームを CPU どうしで最後まで遊ぶので、時間に余裕をもたせる
    testTimeout: 60_000,
  },
});
