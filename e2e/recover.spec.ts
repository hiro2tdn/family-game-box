/**
 * 思わぬことが起きても、遊び続けられるか：
 * - 操作を送った瞬間に通信が切れても、つなぎ直したら送り直されて、ゲームが進む
 * - ゲームの画面でエラーが起きても、真っ白にならず、下のメニューから準備に戻れる
 * - ゲームの途中だけ、画面が自動で消えないように頼む
 */
import { expect, test, type Page } from "@playwright/test";
import { backToSetup, enterRoom, gameTile, openSelectedGame, startButton } from "./helpers";

async function startMole(page: Page) {
  await enterRoom(page);
  await gameTile(page, "もぐらたたき").click();
  await openSelectedGame(page);
  await startButton(page).click();
}

test("操作を送った瞬間に通信が切れても、送り直されてゲームが進む", async ({ page }) => {
  let acts = 0;
  let conns = 0;
  await page.routeWebSocket(/\/api\/rooms\//, (ws) => {
    const server = ws.connectToServer();
    conns++;
    ws.onMessage((m) => {
      // 最初の操作は、サーバーに届けずに通信を切る
      if (String(m).includes('"t":"act"') && ++acts === 1) {
        void server.close();
        void ws.close({ code: 1012 });
        return;
      }
      server.send(m);
    });
  });
  await startMole(page);
  await expect(page.getByText("1 / 15 回目")).toBeVisible();
  await page.locator(".ml-hole:not([disabled])").first().dispatchEvent("pointerdown", undefined, { timeout: 15_000 });
  await expect(page.getByText("2 / 15 回目")).toBeVisible({ timeout: 15_000 });
  expect(conns).toBe(2);
  expect(acts).toBeGreaterThanOrEqual(2);
});

test("ゲームの画面でエラーが起きても、準備に戻れる", async ({ page }) => {
  await page.routeWebSocket(/\/api\/rooms\//, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      const msg = String(m);
      if (!msg.includes('"t":"step"')) return ws.send(m);
      const broken = JSON.parse(msg);
      broken.msg.match.state = {};
      ws.send(JSON.stringify(broken));
    });
  });
  await startMole(page);
  await expect(page.getByText("画面を表示できませんでした")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "読み込み直す" })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/error.png" });
  await backToSetup(page);
});

test("ゲームの途中だけ、画面が消えないように頼む", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { locks: number };
    w.locks = 0;
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => {
          w.locks++;
          const lock = { released: false, release: async () => void (lock.released || ((lock.released = true), w.locks--)) };
          return lock;
        },
      },
    });
  });
  const locks = () => page.evaluate(() => (window as unknown as { locks: number }).locks);
  await enterRoom(page);
  expect(await locks()).toBe(0);
  await openSelectedGame(page);
  await startButton(page).click();
  await expect.poll(locks).toBe(1);
  await backToSetup(page);
  await expect.poll(locks).toBe(0);
});
