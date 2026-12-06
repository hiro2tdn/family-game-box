/**
 * ゲーム選択：種類の中は遊ばれた回数の多い順に並び、そこから選んで遊べる（docs/spec/screens.md の 2.7・2.8）
 */
import { expect, test } from "@playwright/test";
import { backToList, backToSelect, categoryTab, collectErrors, createRoom, gameTiles, openSelectedGame, startButton } from "./helpers";

test("種類の中は遊ばれた回数の多い順で、そこからゲームを選んで始められる", async ({ page, request }) => {
  const errors = collectErrors(page);
  // リバーシを2人で遊んだことにして、種類の中で一番前に出す（一人で遊んだのは数えない）
  for (let i = 0; i < 5; i++) {
    const res = await request.post("/api/stats/play", {
      data: { id: `e2e-popular-${Date.now()}-${i}`, game: "reversi", humans: 2, cpus: 0 },
    });
    expect(res.ok()).toBe(true);
  }

  await createRoom(page);
  await expect(categoryTab(page, "人気")).toHaveCount(0);
  await categoryTab(page, "2人で対戦").click();
  await expect(gameTiles(page).first()).toContainText("リバーシ");
  // 遊ばれた回数はボタンの左下に出て、人数の文字は他のボタンと同じ位置のまま
  const first = gameTiles(page).first();
  await expect(first.locator(".game-tile-plays")).toHaveText(/^\d+回$/);
  await expect(first.locator(".game-tile-note")).toHaveText("2人用");
  expect(
    await first.evaluate((t) => {
      const b = t.getBoundingClientRect();
      const m = t.querySelector(".game-tile-plays")!.getBoundingClientRect();
      return [Math.round(m.left - b.left), Math.round(b.bottom - m.bottom)];
    }),
  ).toEqual([9 + 3, 7 + 3]);
  const notePos = await gameTiles(page).evaluateAll((ts) =>
    ts.map((t) => {
      const b = t.getBoundingClientRect();
      const n = t.querySelector(".game-tile-note")!.getBoundingClientRect();
      return Math.round(n.top - b.top);
    }),
  );
  expect(new Set(notePos).size).toBe(1);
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
  // ゲームの一覧に戻ると、選んだゲームの種類のまま
  await backToList(page);
  await expect(categoryTab(page, "2人で対戦")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTiles(page).filter({ hasText: "リバーシ" })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("評価はゲームごとに1つ（数えずに置きかえ）で、ゲーム選択に出る（表示だけ）", async ({ page, request }) => {
  const errors = collectErrors(page);
  const ratingOf = async (game: string) => {
    const res = await request.get("/api/stats");
    const games = ((await res.json()) as { games: { game: string; rating: number }[] }).games;
    return games.find((g) => g.game === game)?.rating ?? 0;
  };
  const rate = (game: string, rating: unknown) => request.post("/api/stats/rate", { data: { game, rating } });
  expect((await rate("reversi", 1)).ok()).toBe(true);
  expect((await rate("reversi", -1)).ok()).toBe(true);
  expect(await ratingOf("reversi")).toBe(-1);
  expect((await rate("reversi", 2)).status()).toBe(400);
  // 取り消すと評価なし
  expect((await rate("reversi", 0)).ok()).toBe(true);
  expect(await ratingOf("reversi")).toBe(0);
  expect((await rate("reversi", 1)).ok()).toBe(true);

  // ゲームの一覧のボタンに出る（表示だけ。押すボタンはない。説明のところには出さない）
  await createRoom(page);
  await categoryTab(page, "2人で対戦").click();
  const tile = gameTiles(page).filter({ hasText: "リバーシ" });
  await expect(tile.getByRole("img", { name: "高評価" })).toBeVisible();
  // 評価があってもなくても、ボタンの中の行の高さは同じ（文字がずれない）
  const noteHeights = await gameTiles(page).evaluateAll((ts) =>
    ts.map((t) => (t.querySelector(".game-tile-note") as HTMLElement).getBoundingClientRect().height),
  );
  expect(new Set(noteHeights).size).toBe(1);
  // 評価の絵は、人数などの文字の長さによらず、ボタンの右下の同じ位置
  expect(
    await tile.evaluate((t) => {
      const b = t.getBoundingClientRect();
      const m = t.querySelector(".rating-mark")!.getBoundingClientRect();
      return [Math.round(b.right - m.right), Math.round(b.bottom - m.bottom)];
    }),
  ).toEqual([9 + 3, 7 + 3]);
  await tile.click();
  await expect(page.locator(".lobby-dock").getByRole("img", { name: "高評価" })).toHaveCount(0);
  await openSelectedGame(page);
  await expect(page.locator(".game-guide").getByRole("img", { name: "高評価" })).toHaveCount(0);
  await expect(page.locator(".rating-btn")).toHaveCount(0);
  expect(errors).toEqual([]);
});
