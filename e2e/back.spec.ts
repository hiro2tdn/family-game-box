/**
 * 戻る操作（docs/spec/screens.md の 2.7）：戻るボタンは下のメニューに1つだけで、1つ前の画面に戻る。
 * スマホやブラウザの「戻る」も同じ動きで、部屋の画面からサイトの外へ出てしまわない
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, enterRoom, openSelectedGame, startButton } from "./helpers";

const menu = (page: Page) => page.locator(".play-menu");
const backButton = (page: Page) => menu(page).locator(".menu-back");
const list = (page: Page) => page.getByRole("group", { name: "ゲームの種類", exact: true });

test("ブラウザの「戻る」で、1つ前の画面に戻る", async ({ page }) => {
  const errors = collectErrors(page);
  const code = await enterRoom(page);
  await expect(backButton(page)).toHaveText("‹ 部屋を出る");

  // ゲームの画面 →「戻る」→ ゲームの一覧
  await openSelectedGame(page);
  await expect(backButton(page)).toHaveText("‹ ゲーム一覧に戻る");
  await page.goBack();
  await expect(list(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`\\?room=${code}$`));

  // ゲーム中 →「戻る」→「ゲームをやめる？」→ もう一度「戻る」で閉じる（ゲームは続く）
  await openSelectedGame(page);
  await startButton(page).click();
  await expect(backButton(page)).toHaveText("‹ ゲーム選択に戻る");
  await page.goBack();
  await expect(menu(page)).toContainText("ゲームをやめる？");
  await page.goBack();
  await expect(backButton(page)).toHaveText("‹ ゲーム選択に戻る");
  // 「戻る」→「はい」でゲーム選択へ
  await page.goBack();
  await menu(page).getByRole("button", { name: "はい", exact: true }).click();
  await expect(startButton(page)).toBeVisible();

  // ゲームの一覧 →「戻る」→「部屋を出る？」→「はい」でトップへ
  await page.goBack();
  await expect(list(page)).toBeVisible();
  await page.goBack();
  await expect(menu(page)).toContainText("部屋を出る？");
  await menu(page).getByRole("button", { name: "はい", exact: true }).click();
  await expect(page.getByRole("heading", { name: "部屋", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "部屋に入る", exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/room=/);
  expect(errors).toEqual([]);
});
