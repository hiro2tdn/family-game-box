/**
 * ゲーム中の「遊び方」（docs/spec/screens.md の 2.7）：下のメニューのボタンで、ゲームの説明と遊び方を盤に重ねて見られる
 */
import { expect, test } from "@playwright/test";
import { collectErrors, createRoom, expectFitsWidth, openSelectedGame, startButton } from "./helpers";

test("ゲーム中に「遊び方」を開いて閉じる", async ({ page }) => {
  const errors = collectErrors(page);
  await createRoom(page);
  await openSelectedGame(page);
  await startButton(page).click();

  const menu = page.locator(".play-menu");
  const sheet = page.getByRole("dialog", { name: "遊び方" });
  await menu.getByRole("button", { name: "遊び方", exact: true }).click();
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".game-guide-rules li").first()).toBeVisible();
  await expectFitsWidth(page, "遊び方");
  if (process.env.SHOT) {
    await page.waitForTimeout(400); // 開くときの動きが終わってから
    await page.screenshot({ path: `${process.env.SHOT}/guide-open.png` });
  }

  await sheet.getByRole("button", { name: "閉じる", exact: true }).click();
  await expect(sheet).toBeHidden();

  // スマホの「戻る」でも閉じる（ゲームは続く）
  await menu.getByRole("button", { name: "遊び方", exact: true }).click();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(menu.locator(".menu-back")).toHaveText("‹ ゲーム選択に戻る");
  await expect(menu).not.toContainText("ゲームをやめる？");
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/guide-closed.png` });
  expect(errors).toEqual([]);
});
