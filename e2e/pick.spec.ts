/**
 * ゲーム選択：種類のタブはなく、全部のゲームが名前の読みの順に並び、選ぶとゲームの画面の絵が出る。そこから選んで遊べる（docs/spec/screens.md の 2.7）
 */
import { expect, test } from "@playwright/test";
import { backToSelect, choiceGroup, collectErrors, enterRoom, gameTile, gameTiles, openSelectedGame, startButton } from "./helpers";

test("全部のゲームが名前の順に並び、選ぶと画面の絵が出て、そこからゲームを始められる", async ({ page }) => {
  const errors = collectErrors(page);
  await enterRoom(page);
  // 種類のタブはなく、全部のゲームが1つの一覧に、名前の読みの順で並ぶ
  await expect(page.locator(".cat-tab")).toHaveCount(0);
  await expect(gameTiles(page)).toHaveCount(54);
  await expect(gameTiles(page).nth(0)).toContainText("いい子わるい子");
  await expect(gameTiles(page).nth(1)).toContainText("椅子取りゲーム");
  await expect(gameTiles(page).nth(2)).toContainText("いぬねこ将棋");
  await expect(gameTiles(page).last()).toContainText("連鎖ドロップ");
  await expect(page.locator(".game-tile-plays")).toHaveCount(0);
  // 部屋ができたときはリバーシが選ばれていて、一覧の下のほうでも見えている
  await expect(gameTile(page, "リバーシ")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTile(page, "リバーシ")).toBeInViewport();
  // 選んだら、一覧のまま下にゲームの画面の絵と、名前と説明が出る
  await gameTile(page, "いぬねこ将棋").click();
  await expect(page.locator(".lobby-dock-label")).toContainText("いぬねこ将棋");
  await expect(page.locator(".lobby-dock-shot")).toHaveAttribute("src", "/previews/inuneko.webp");
  await gameTile(page, "リバーシ").click();
  await expect(page.locator(".lobby-dock-label")).toContainText("リバーシ");
  const shot = page.locator(".lobby-dock-shot");
  await expect(shot).toHaveAttribute("src", "/previews/reversi.webp");
  await expect(shot).toBeInViewport();
  // 絵が読みこめている
  await expect.poll(() => shot.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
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
  await expect(page.locator(".play-menu").getByRole("button", { name: "準備に戻る" })).toBeVisible();
  // ゲーム選択（ゲームの一覧）に戻ると、選んだゲームが選ばれたまま見えている
  await backToSelect(page);
  await expect(gameTile(page, "リバーシ")).toHaveAttribute("aria-pressed", "true");
  await expect(gameTile(page, "リバーシ")).toBeInViewport();
  expect(errors).toEqual([]);
});

test("ブラウザのバーが出ている Pixel 8 でも、ゲームの一覧が3列×3段、切れずに見える", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 732 });
  await enterRoom(page);
  const list = page.locator(".lobby-games");
  await list.evaluate((el) => el.scrollTo(0, 0));
  const box = (await list.boundingBox())!;
  const tiles = await gameTiles(page).evaluateAll((els) => els.slice(0, 9).map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(new Set(tiles.map((t) => Math.round(t.x))).size).toBe(3);
  expect(new Set(tiles.map((t) => Math.round(t.y))).size).toBe(3);
  for (const t of tiles) expect(t.bottom).toBeLessThanOrEqual(box.y + box.height);
});
