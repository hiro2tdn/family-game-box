/**
 * ゲーム選択：種類の中はゲーム一覧の順に並び、そこから選んで遊べる（docs/spec/screens.md の 2.7）
 */
import { expect, test } from "@playwright/test";
import { backToList, backToSelect, categoryTab, choiceGroup, collectErrors, enterRoom, gameTiles, openSelectedGame, startButton } from "./helpers";

test("種類の中はゲーム一覧の順で、遊ばれた回数は出ず、そこからゲームを選んで始められる", async ({ page }) => {
  const errors = collectErrors(page);
  await enterRoom(page);
  await expect(categoryTab(page, "人気")).toHaveCount(0);
  // 種類は「定番」が一番左で、はじめはそこが開いている
  await expect(page.locator(".cat-tab").first()).toHaveText("定番");
  await expect(categoryTab(page, "定番")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTiles(page).nth(0)).toContainText("リバーシ");
  await expect(gameTiles(page).nth(1)).toContainText("チェス");
  // 上の列はグループ（定番・世界の遊び・オリジナル）。オリジナルの中だけ、下の列で種類を選ぶ
  await expect(page.locator(".group-tab")).toHaveText(["定番", "世界の遊び", "オリジナル"]);
  await expect(page.locator(".cat-tabs")).toHaveCount(0);
  await categoryTab(page, "世界の遊び").click();
  await expect(gameTiles(page).nth(0)).toContainText("ナインメンズモリス");
  await categoryTab(page, "オリジナル").click();
  await expect(categoryTab(page, "2人で対戦")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTiles(page).nth(0)).toContainText("いぬねこ将棋");
  await categoryTab(page, "カード").click();
  await expect(categoryTab(page, "オリジナル")).toHaveAttribute("aria-pressed", "true");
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
