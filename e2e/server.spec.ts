/**
 * 部屋のサーバーがゲームの判定役になっていることを、画面から確かめる（src/worker/hub.ts）：
 * - CPU と遊ぶとき、CPU の手はサーバーが指し、読み込み直してもサーバーのゲームの続きから遊べる
 * - スマホに届くゲームには、乱数の種と操作の履歴が入っていない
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
  await expect.poll(async () => (await saved(page))?.match?.step ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
  const match = (await saved(page)).match;
  expect(match).not.toHaveProperty("session");
  expect(match).not.toHaveProperty("seed");
  await page.reload();
  await expect(inGame(page)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await saved(page))?.match?.id).toBe(match.id);
  expect(errors).toEqual([]);
});

test("古い版の画面は部屋に入れず、読み込み直すよう言われる", async ({ page }) => {
  const code = await enterRoom(page);
  const msg = await page.evaluate(
    (code) =>
      new Promise<string>((resolve) => {
        const ws = new WebSocket(`ws://${location.host}/api/rooms/${code}/ws?v=old`);
        ws.onmessage = (e) => resolve(String(e.data));
        setTimeout(() => resolve("{}"), 5000);
      }),
    code,
  );
  expect(JSON.parse(msg)).toMatchObject({ type: "error", reason: "version" });
});
