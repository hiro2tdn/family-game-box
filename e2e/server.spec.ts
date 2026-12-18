/**
 * 部屋のサーバーがゲームの判定役になっていることを、画面から確かめる（src/worker/hub.ts）：
 * - CPU と遊ぶとき、CPU の手もサーバーを通って履歴に入り、読み込み直してもサーバーのゲームの続きから遊べる
 * - 古い版の画面は部屋に入れず、読み込み直すよう言われる（新しいルールのサーバーと判定が食い違わないように）
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, enterRoom, openSelectedGame, startButton } from "./helpers";

/** ブラウザに残っている、遊んでいるゲーム（App.tsx の SAVE_KEY） */
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem("kazoku-game-box:play") ?? "null"));
const inGame = (p: Page) => p.locator(".play-menu").getByText("ゲーム選択に戻る");

test("一人で CPU と遊ぶ：CPU が先に指し、読み込み直しても同じゲームが続く", async ({ page }) => {
  const errors = collectErrors(page);
  await enterRoom(page);
  await openSelectedGame(page);
  // 自分が後手（白）なので、CPU が先に指す
  await page.getByRole("button", { name: "白", exact: true }).click();
  await startButton(page).click();
  await expect(inGame(page)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await saved(page))?.match?.session.log.length ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
  const seed = (await saved(page)).match.session.seed;
  await page.reload();
  await expect(inGame(page)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await saved(page))?.match?.session.seed).toBe(seed);
  expect(errors).toEqual([]);
});

test("古い版の画面は部屋に入れず、読み込み直すよう言われる", async ({ page }) => {
  await enterRoom(page);
  const msg = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const ws = new WebSocket(`ws://${location.host}/api/rooms/1234/ws?key=test&v=old`);
        ws.onmessage = (e) => resolve(String(e.data));
        setTimeout(() => resolve("{}"), 5000);
      }),
  );
  expect(JSON.parse(msg)).toMatchObject({ type: "error", reason: "version" });
});
