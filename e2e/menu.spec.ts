/**
 * 下のメニュー（docs/spec/screens.md の 2.7）：右の進むボタンが出ても消えても、画面がずれない
 */
import { expect, test, type Page } from "@playwright/test";
import { enterRoom, openSelectedGame, startButton } from "./helpers";

const menu = (page: Page) => page.locator(".play-menu");
/** メニューの位置と高さ */
const place = (page: Page) => menu(page).evaluate((el) => ({ top: el.getBoundingClientRect().top, height: el.getBoundingClientRect().height }));

test("下のメニューの右のボタンが消えても、画面がずれない", async ({ page }) => {
  await enterRoom(page);

  // ゲームの一覧：「部屋を出る？」に変わると「次へ」が消える
  const list = await place(page);
  await menu(page).locator(".menu-back").click();
  await expect(menu(page)).toContainText("部屋を出る？");
  expect(await place(page)).toEqual(list);
  await menu(page).getByRole("button", { name: "いいえ" }).click();

  // ゲームの画面もゲーム中も、メニューの高さは同じ
  await openSelectedGame(page);
  expect((await place(page)).height).toBe(list.height);
  await startButton(page).click();
  const restart = menu(page).getByRole("button", { name: "やり直す" });
  await expect(restart).toBeVisible();
  const playing = await place(page);
  expect(playing.height).toBe(list.height);

  // 結果が出る前のように「やり直す」がなくなっても、「？」は動かない
  const guide = menu(page).getByRole("button", { name: "遊び方" });
  const before = await guide.boundingBox();
  // 「？」は右の端（自分の欄の右の端とそろう）。「やり直す」はその左に、間をあけて並ぶ
  const right = (b: { x: number; width: number } | null) => b!.x + b!.width;
  expect(right(before)).toBeCloseTo(right(await page.locator(".player-info").boundingBox()), 0);
  expect(before!.x - right(await restart.boundingBox())).toBeGreaterThanOrEqual(12);
  await restart.evaluate((el) => (el.style.display = "none"));
  expect(await guide.boundingBox()).toEqual(before);
  expect(await place(page)).toEqual(playing);
});
