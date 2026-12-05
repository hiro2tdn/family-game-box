/**
 * 2人がそれぞれのスマホ（別々のブラウザ）から同じ部屋に入って、一緒に遊べるか確かめる。
 * ブラウザを分けるので、localStorage の入れかえはいらない
 */
import { expect, test } from "@playwright/test";
import { backToSelect, collectErrors, createRoom, openSelectedGame, startButton } from "./helpers";

test("2人で同じ部屋に入り、一緒に始めて、そろってゲーム選択に戻れる", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errorsA = collectErrors(a);
  const errorsB = collectErrors(b);

  const code = await createRoom(a);
  // あとから入る人は、トップの「遊んでいる部屋」から選ぶ
  await b.goto("/");
  await b.getByRole("button", { name: new RegExp(`部屋 ${code}`) }).click();
  await expect(b.getByRole("button", { name: "つぎへ", exact: true })).toBeVisible({ timeout: 30_000 });

  // 名前を入れると、相手の画面にも出る
  await b.getByRole("button", { name: "名前と色", exact: true }).click();
  await b.getByLabel("あなたの名前").fill("はなこ");
  await b.getByRole("button", { name: "OK", exact: true }).click();
  await expect(a.getByText("はなこ")).toBeVisible({ timeout: 30_000 });

  // 1人が「始める」を押すと、2人ともゲームの画面になる（はじめにえらばれているゲーム）
  await openSelectedGame(a);
  await startButton(a).click();
  for (const p of [a, b]) {
    await expect(p.locator(".play-menu").getByText(/あなたは/)).toBeVisible({ timeout: 30_000 });
  }

  // 「ゲーム選択に戻る」で、2人ともゲーム選択に戻る
  await backToSelect(a);
  await expect(b.getByRole("button", { name: "つぎへ", exact: true })).toBeVisible({ timeout: 30_000 });

  expect([...errorsA, ...errorsB]).toEqual([]);
});
