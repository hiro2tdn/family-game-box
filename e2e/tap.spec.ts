/**
 * 1回タップで操作できること（押しまちがい対策の「もう一度タップ」はしない）
 */
import { expect, test } from "@playwright/test";
import { categoryTab, collectErrors, enterRoom, gameTiles, openSelectedGame, startButton } from "./helpers";

test("ドット＆ボックスは、線を1回タップすると引ける", async ({ page }) => {
  const errors = collectErrors(page);
  await enterRoom(page);
  await categoryTab(page, "並べる・陣取り").click();
  await gameTiles(page).filter({ hasText: "ドット＆ボックス" }).click();
  await openSelectedGame(page);
  await startButton(page).click();

  // 自分の番になると、引ける線のタップの範囲が出る（先が CPU なら CPU が引くのを待つ）
  const hits = page.locator(".bx-hit");
  // 線は太さのない形なので、指と同じように線の真ん中の位置をタップする
  await expect(hits.first()).toBeAttached({ timeout: 15_000 });
  const drawn = await page.locator(".bx-line").count();
  const box = await hits.first().boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page.locator(".bx-line")).toHaveCount(drawn + 1);
  expect(errors).toEqual([]);
});
