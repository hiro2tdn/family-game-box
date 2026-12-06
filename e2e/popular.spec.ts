/**
 * ゲーム選択の「人気」：遊ばれた回数の多いゲームが並び、そこから選んで遊べる（docs/spec/screens.md の 2.7・2.8）
 */
import { expect, test } from "@playwright/test";
import { backToList, backToSelect, categoryTab, collectErrors, createRoom, gameTiles, openSelectedGame, startButton } from "./helpers";

test("ゲーム選択の「人気」から、ゲームを選んで始められる", async ({ page, request }) => {
  const errors = collectErrors(page);
  // リバーシを2人で遊んだことにして、人気に出す（一人で遊んだのは数えない）
  for (let i = 0; i < 3; i++) {
    const res = await request.post("/api/stats/play", {
      data: { id: `e2e-popular-${Date.now()}-${i}`, game: "reversi", humans: 2, cpus: 0 },
    });
    expect(res.ok()).toBe(true);
  }

  await createRoom(page);
  await categoryTab(page, "人気").click();
  await gameTiles(page).filter({ hasText: "リバーシ" }).click();
  // 選んだら、一覧のまま下にゲームの名前と説明が出る
  await expect(page.locator(".lobby-dock-label")).toContainText("リバーシ");
  await expect(page.locator(".lobby-dock-desc")).toBeInViewport();
  await openSelectedGame(page);
  // ゲームの画面では、説明と「始める」が、スクロールしなくても見えている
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

test("結果の画面の評価は、1回のゲームにつき1つ（後から来たもので置きかえ）で、ゲーム選択に数が出る", async ({ page, request }) => {
  const errors = collectErrors(page);
  const count = async () => {
    const res = await request.get("/api/stats");
    const games = ((await res.json()) as { games: { game: string; good: number; bad: number }[] }).games;
    return games.find((g) => g.game === "reversi") ?? { good: 0, bad: 0 };
  };
  const before = await count();
  const id = `e2e-rate-${Date.now()}`;
  for (const rating of [1, -1, 1]) {
    expect((await request.post("/api/stats/rate", { data: { id, game: "reversi", rating } })).ok()).toBe(true);
  }
  expect((await request.post("/api/stats/rate", { data: { id: `${id}-2`, game: "reversi", rating: -1 } })).ok()).toBe(true);
  expect((await request.post("/api/stats/rate", { data: { id, game: "reversi", rating: 2 } })).status()).toBe(400);
  const after = await count();
  expect(after.good - before.good).toBe(1);
  expect(after.bad - before.bad).toBe(1);
  // 取り消すと数から外れる
  expect((await request.post("/api/stats/rate", { data: { id: `${id}-2`, game: "reversi", rating: 0 } })).ok()).toBe(true);
  expect((await count()).bad).toBe(before.bad);

  // ゲーム選択で選ぶと、下の欄に評価の数が出る
  await createRoom(page);
  await categoryTab(page, "2人で対戦").click();
  await gameTiles(page).filter({ hasText: "リバーシ" }).click();
  await expect(page.locator(".lobby-dock-label .rating-count")).toBeVisible();
  // ゲームの一覧のボタンと、ゲームの画面（説明）にも出る（表示だけ。押すボタンはない）
  await expect(gameTiles(page).filter({ hasText: "リバーシ" }).locator(".rating-count")).toBeVisible();
  await openSelectedGame(page);
  await expect(page.locator(".game-guide-name .rating-count")).toBeVisible();
  await expect(page.locator(".rating-btn")).toHaveCount(0);
  expect(errors).toEqual([]);
});
