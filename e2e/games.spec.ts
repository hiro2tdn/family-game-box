/**
 * すべてのゲームを、スマホの幅（375px）で1つずつ始めて確かめる（新しいゲームも自動で入る）：
 * - ゲームの画面が出ること
 * - 画面が横にはみ出さないこと（ゲーム選択も）
 * - エラーが起きないこと
 * 一人で部屋を作り、空いた席は CPU（e2e 用のビルドでは、どのゲームも CPU で席を埋められる：registry.ts）。「始める」を押せないゲームは飛ばす。
 * ゲームの種類ごとに1つのテストにして、並べて動かす
 */
import { expect, test } from "@playwright/test";
import { CATEGORIES } from "../src/platform/types";
import { backToList, backToSelect, categoryTab, collectErrors, createRoom, expectFitsWidth, gameTiles, openSelectedGame, startButton } from "./helpers";

for (const category of CATEGORIES) {
  test(`${category.name}のゲームを、一人で始められる`, async ({ page }) => {
    const errors = collectErrors(page);
    await createRoom(page);
    await categoryTab(page, category.name).click();
    await expectFitsWidth(page, `${category.name}のゲームの一覧`);
    const games = gameTiles(page);
    const count = await games.count();
    expect(count).toBeGreaterThan(0);
    const skipped: string[] = [];

    for (let i = 0; i < count; i++) {
      const button = games.nth(i);
      const name = (await button.innerText()).split("\n")[0];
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
        await expect(page.locator(".play-menu").getByRole("button", { name: "ゲーム選択に戻る" })).toBeVisible();
        await page.waitForTimeout(500); // 盤が描かれるのを待つ
        await expectFitsWidth(page, `${name}のゲーム中`);
        expect(errors, `${name}でエラーが起きた`).toEqual([]);
        await backToSelect(page);
        await backToList(page);
      });
    }
    expect(errors).toEqual([]);
    test.info().annotations.push({ type: "games", description: `${count - skipped.length}/${count}個始めた（飛ばした：${skipped.join("・") || "なし"}）` });
    expect(skipped.length, "一人で始められるゲームが1つもない").toBeLessThan(count);
  });
}
