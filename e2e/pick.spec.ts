/**
 * ゲーム選択：種類の中はゲーム一覧の順に並び、そこから選んで遊べる。いいね（docs/spec/screens.md の 2.7・2.8）
 */
import { expect, test } from "@playwright/test";
import { backToList, backToSelect, categoryTab, choiceGroup, collectErrors, enterRoom, gameTiles, openSelectedGame, startButton } from "./helpers";

test("種類の中はゲーム一覧の順で、遊ばれた回数は出ず、そこからゲームを選んで始められる", async ({ page, request }) => {
  const errors = collectErrors(page);
  // いいねがついても並びは変わらない（定番で2番目のチェスは2番目のまま）
  expect((await request.post("/api/stats/like", { data: { game: "chess", liked: true } })).ok()).toBe(true);
  await enterRoom(page);
  await expect(categoryTab(page, "人気")).toHaveCount(0);
  // 種類は「定番」が一番左で、はじめはそこが開いている
  await expect(page.locator(".cat-tab").first()).toHaveText("定番");
  await expect(categoryTab(page, "定番")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTiles(page).nth(0)).toContainText("リバーシ");
  await expect(gameTiles(page).nth(1)).toContainText("チェス");
  await categoryTab(page, "2人で対戦").click();
  await expect(gameTiles(page).nth(0)).toContainText("いぬねこ将棋");
  await categoryTab(page, "定番").click();
  await expect(page.locator(".game-tile-plays")).toHaveCount(0);
  await gameTiles(page).filter({ hasText: "リバーシ" }).click();
  // 選んだら、一覧のまま下にゲームの名前と説明が出る
  await expect(page.locator(".lobby-dock-label")).toContainText("リバーシ");
  await expect(page.locator(".lobby-dock-desc")).toBeInViewport();
  await openSelectedGame(page);
  // ゲームの画面では、説明と「始める」が、スクロールしなくても見えている
  await expect(page.locator(".game-guide-name")).toContainText("リバーシ");
  await expect(page.locator(".game-guide-desc")).toBeInViewport();
  await expect(startButton(page)).toBeInViewport();
  // 一人で2人用のゲーム：CPU が入るので、強さを3段階から選べる（はじめは「普通」）
  const level = choiceGroup(page, "CPU の強さ");
  await expect(level.getByRole("button")).toHaveText(["弱い", "普通", "強い"]);
  await expect(level.getByRole("button", { name: "普通" })).toHaveAttribute("aria-pressed", "true");
  await level.getByRole("button", { name: "強い" }).click();
  await expect(level.getByRole("button", { name: "強い" })).toHaveAttribute("aria-pressed", "true");

  await startButton(page).click();
  await expect(page.locator(".play-menu").getByRole("button", { name: "ゲーム選択に戻る" })).toBeVisible();
  await backToSelect(page);
  // ゲームの一覧に戻ると、選んだゲームの種類のまま
  await backToList(page);
  await expect(categoryTab(page, "定番")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTiles(page).filter({ hasText: "リバーシ" })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("いいねはゲームごとに1つ（数えずに置きかえ）で、ゲームの画面のハートで押し、ゲーム選択に出る", async ({ page, request }) => {
  const errors = collectErrors(page);
  const likedOf = async (game: string) => {
    const res = await request.get("/api/stats");
    const games = ((await res.json()) as { games: { game: string; liked: boolean }[] }).games;
    return games.find((g) => g.game === game)?.liked ?? false;
  };
  const like = (game: string, liked: unknown) => request.post("/api/stats/like", { data: { game, liked } });
  expect((await like("reversi", true)).ok()).toBe(true);
  expect(await likedOf("reversi")).toBe(true);
  expect((await like("reversi", 1)).status()).toBe(400);
  expect((await like("reversi", false)).ok()).toBe(true);
  expect(await likedOf("reversi")).toBe(false);
  expect((await like("reversi", true)).ok()).toBe(true);

  // ゲームの一覧のボタンに出る（表示だけ）
  await enterRoom(page);
  await categoryTab(page, "定番").click();
  const tile = gameTiles(page).filter({ hasText: "リバーシ" });
  await expect(tile.getByRole("img", { name: "いいね" })).toBeVisible();
  // いいねがあってもなくても、ボタンの中の行の高さは同じ（文字がずれない）
  const noteHeights = await gameTiles(page).evaluateAll((ts) =>
    ts.map((t) => (t.querySelector(".game-tile-note") as HTMLElement).getBoundingClientRect().height),
  );
  expect(new Set(noteHeights).size).toBe(1);
  // いいねの絵は、人数などの文字の長さによらず、ボタンの右下の同じ位置
  expect(
    await tile.evaluate((t) => {
      const b = t.getBoundingClientRect();
      const m = t.querySelector(".like-mark")!.getBoundingClientRect();
      return [Math.round(b.right - m.right), Math.round(b.bottom - m.bottom)];
    }),
  ).toEqual([9 + 3, 7 + 3]);
  await tile.click();
  await openSelectedGame(page);
  // ゲームの画面の名前の右にハートのボタン。押すと外れて、もう一度押すとつく（ボタンの大きさは変わらない）
  const heart = page.locator(".game-guide").getByRole("button", { name: "いいね" });
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  const size = await heart.boundingBox();
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => likedOf("reversi")).toBe(false);
  expect(await heart.boundingBox()).toEqual(size);
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => likedOf("reversi")).toBe(true);
  expect(errors).toEqual([]);
});
