/**
 * タワーバトル（時間が流れ続けるゲーム）：2人で遊んで、塔を建てる・敵を送るのが両方の画面に出ること、
 * ゲームの時計が本当の時間と同じ速さで進み、2人の画面でそろっていること
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, enterRoom, gameTile, openSelectedGame, readyButton } from "./helpers";

/** 画面の「残り」の時間（秒） */
async function left(page: Page): Promise<number> {
  const text = await page.locator(".tw-stats dd").nth(3).innerText();
  const [m, s] = text.split(":").map(Number);
  return m * 60 + s;
}

test("タワーバトル：2人で塔を建てて敵を送り合える。時計は2人でそろって進む", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  const errors = [collectErrors(page), collectErrors(other)];
  for (const [i, p] of [page, other].entries()) {
    await p.routeWebSocket(/\/api\/rooms\//, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((m) => server.send(m));
      server.onMessage((m) => {
        if (String(m).includes('"t":"reject"')) errors[i].push(String(m));
        ws.send(m);
      });
    });
  }
  const code = await enterRoom(page);
  await enterRoom(other, code);
  await gameTile(page, "タワーバトル").click();
  await openSelectedGame(page);
  await expect(readyButton(other)).toBeVisible();
  await readyButton(page).click();
  await readyButton(other).click();
  const slime = page.getByRole("button", { name: /^スライムを送る/ });
  await expect(slime).toBeEnabled({ timeout: 15_000 });

  // 時計は、誰も操作しなくても本当の時間と同じ速さで進む（どちらの画面でも）
  const from = await left(page);
  const began = Date.now();
  await page.waitForTimeout(6000);
  const passed = from - (await left(page));
  expect(Math.abs(passed - (Date.now() - began) / 1000)).toBeLessThanOrEqual(1.6);
  expect(Math.abs((await left(page)) - (await left(other)))).toBeLessThanOrEqual(1);

  // 塔を建てると、自分のコインが減り、相手の画面の小さな陣地にも出る（どの道でも、左の列の真ん中あたりは空き）
  await page.getByRole("button", { name: "1列目6段目のマス", exact: true }).click();
  // 二度押ししても、同じ場所に出るスライムのボタンは押したことにならない（収入が増えないことを、下で確かめる）
  await page.locator(".tw-card").filter({ hasText: "弓" }).dblclick();
  await expect(other.locator(".tw-mini rect")).toHaveCount(2);
  await expect(page.locator(".tw-stats dd").nth(2)).toHaveText("+25");
  // 塔を押すと、強くしたり売ったりできる
  await page.getByRole("button", { name: "1列目6段目のマス", exact: true }).click();
  await expect(page.locator(".tw-card").filter({ hasText: "強さ1" })).toBeVisible();
  await page.locator(".tw-card").filter({ hasText: "閉じる" }).click();
  // 敵を送ると収入が増え、相手の陣地に敵が出る
  await slime.click();
  await expect(page.locator(".tw-stats dd").nth(2)).toHaveText("+26");
  await page.locator(".tw-other").click();
  await expect(page.locator(".tw-mini circle")).not.toHaveCount(1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/tower-watch.png` });
  expect(errors).toEqual([[], []]);
});
