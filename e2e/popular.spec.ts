/**
 * ゲーム選択の「人気」：遊ばれた回数の多いゲームがならび、そこからえらんで遊べる（docs/spec.md の 2.7・2.8）
 */
import { expect, test } from "@playwright/test";
import { backToList, backToSelect, categoryTab, collectErrors, createRoom, gameTiles, startButton } from "./helpers";

test("ゲーム選択の「人気」から、ゲームをえらんで始められる", async ({ page, request }) => {
  const errors = collectErrors(page);
  // リバーシを遊んだことにして、人気に出す
  for (let i = 0; i < 3; i++) {
    const res = await request.post("/api/stats/play", {
      data: { id: `e2e-popular-${Date.now()}-${i}`, game: "reversi", humans: 1, cpus: 1 },
    });
    expect(res.ok()).toBe(true);
  }

  await createRoom(page);
  await categoryTab(page, "人気").click();
  await gameTiles(page).filter({ hasText: "リバーシ" }).click();
  // 選んだゲームの説明と「始める」が、スクロールしなくても見えている
  await expect(page.locator(".game-guide-name")).toContainText("リバーシ");
  await expect(page.locator(".game-guide-desc")).toBeInViewport();
  await expect(startButton(page)).toBeInViewport();

  await startButton(page).click();
  await expect(page.locator(".play-menu").getByRole("button", { name: "ゲーム選択に戻る" })).toBeVisible();
  await backToSelect(page);
  // ゲームの一覧に戻っても「人気」のまま
  await backToList(page);
  await expect(categoryTab(page, "人気")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTiles(page).filter({ hasText: "リバーシ" })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
