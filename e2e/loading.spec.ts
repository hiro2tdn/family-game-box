/**
 * 読み込みのしくみ：部屋の画面はあとから読む・読み込み直しても続きに戻れる・
 * 新しい版が出てファイルが見つからないときは1回だけ読み込み直す・ファイルのキャッシュ
 */
import { expect, test } from "@playwright/test";
import { collectErrors, enterRoom, openSelectedGame, startButton } from "./helpers";

/** ゲーム中だけにある「やり直す」（「ゲーム選択に戻る」はゲームのページにもあるので、こちらで確かめる） */
const restartButton = (page: import("@playwright/test").Page) =>
  page.locator(".play-menu").getByRole("button", { name: "やり直す" });

test("ゲーム中に読み込み直しても、同じゲームの続きに戻れる", async ({ page }) => {
  const errors = collectErrors(page);
  await enterRoom(page);
  await openSelectedGame(page);
  await startButton(page).click();
  await expect(restartButton(page)).toBeVisible();

  await page.reload();
  await expect(restartButton(page)).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test("部屋の画面のファイルが見つからないときは、1回だけ読み込み直して入れる", async ({ page }) => {
  const errors = collectErrors(page);
  const code = await enterRoom(page);
  // 前の版の画面を開いたまま新しい版が出た、ということにする（最初の1回だけ部屋の画面のファイルが見つからない）
  let requests = 0;
  await page.route(/\/assets\/OnlinePlay-[^/]+\.js$/, (route) =>
    requests++ === 0 ? route.fulfill({ status: 404, body: "" }) : route.continue(),
  );
  await page.goto(`/?room=${code}`);
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});

test("名前にハッシュの付いたファイルは、ブラウザに長く残す", async ({ page, request }) => {
  await page.goto("/");
  const src = await page.locator("script[type=module][src^='/assets/']").first().getAttribute("src");
  expect(src).toBeTruthy();
  const res = await request.get(src!);
  expect(res.ok()).toBe(true);
  expect(res.headers()["cache-control"]).toContain("immutable");
});
