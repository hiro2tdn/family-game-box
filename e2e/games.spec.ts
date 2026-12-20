/**
 * すべてのゲームを、スマホの幅（375px）で1つずつ始めて確かめる（新しいゲームも自動で入る）：
 * - ゲームの画面が出ること
 * - 画面が横にはみ出さないこと（ゲーム選択も）
 * - エラーが起きないこと
 * 一人で部屋を作り、空いた席は CPU（e2e 用のビルドでは、どのゲームも CPU で席を埋められる：registry.ts）。「始める」を押せないゲームは飛ばす。
 * 一覧の順で PARTS 個のテストに分けて、並べて動かす（E2E_GAMES=名前 でそのゲームだけ）
 */
import { expect, test } from "@playwright/test";
import { backToList, backToSelect, collectErrors, enterRoom, expectFitsWidth, gamesOfPart, gameTile, openSelectedGame, startButton } from "./helpers";

/** いくつのテストに分けるか */
const PARTS = 6;

for (let part = 0; part < PARTS; part++) {
  test(`ゲームを、一人で始められる（${part + 1}/${PARTS}）`, async ({ page }) => {
    const errors = collectErrors(page);
    await enterRoom(page);
    await expectFitsWidth(page, "ゲームの一覧");
    const names = await gamesOfPart(page, part, PARTS);
    const count = names.length;
    const skipped: string[] = [];

    for (const name of names) {
      const button = gameTile(page, name);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".lobby-dock-label")).toContainText(name);
      await openSelectedGame(page);
      await expect(page.locator(".game-guide-name")).toContainText(name);
      await expectFitsWidth(page, `${name}のゲーム選択`);
      if (await startButton(page).isDisabled()) {
        skipped.push(name); // 人どうしでしか遊べない
        await backToList(page);
        continue;
      }

      await test.step(name, async () => {
        await startButton(page).click();
        await expect(page.locator(".play-menu").getByRole("button", { name: "準備に戻る" })).toBeVisible();
        await page.waitForTimeout(500); // 盤が描かれるのを待つ
        await expectFitsWidth(page, `${name}のゲーム中`);
        expect(errors, `${name}でエラーが起きた`).toEqual([]);
        await backToSelect(page);
      });
    }
    expect(errors).toEqual([]);
    test.info().annotations.push({ type: "games", description: `${count - skipped.length}/${count}個始めた（飛ばした：${skipped.join("・") || "なし"}）` });
    if (count > 0) expect(skipped.length, "一人で始められるゲームが1つもない").toBeLessThan(count);
  });
}
