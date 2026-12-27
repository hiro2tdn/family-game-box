/**
 * 村攻めバトル（時間が流れ続ける2人用のゲーム）：2人で、村作り → 部隊選び → 戦いと進み、部隊を出すと両方の画面に出ること、
 * 作っている途中の村が、読み込み直しても残ること、戦いの時計が本当の時間と同じ速さで、2人の画面でそろって進むこと
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, enterRoom, expectFitsWidth, gameTile, openSelectedGame, readyButton } from "./helpers";

/** 盤の、横 x・縦 y（0〜1）のところを押す */
async function tapBoard(page: Page, x: number, y: number) {
  const b = (await page.locator(".vl-board, .vl-field").boundingBox())!;
  await page.mouse.click(b.x + b.width * x, b.y + b.height * y);
}
const button = (page: Page, name: string) => page.locator(".vl-buttons").getByRole("button", { name, exact: true });
async function left(page: Page): Promise<number> {
  const [m, s] = (await page.locator(".vl-time b").innerText()).split(":").map(Number);
  return m * 60 + s;
}

/** 背の低いスマホでも、中身が全部入ること */
async function expectFits(page: Page, what: string) {
  const size = page.viewportSize()!;
  for (const height of [740, 667, 600, 553]) {
    await page.setViewportSize({ width: 375, height });
    await page.waitForTimeout(100);
    const over = await page.locator(".kit-body").evaluate((e) => Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth));
    expect(over, `${what}：高さ ${height}px で中身がはみ出している`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize(size);
}

test("村攻めバトル：2人で村を作り、部隊を選び、同時に攻められる", async ({ page, browser }) => {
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
  await gameTile(page, "村攻めバトル").click();
  await openSelectedGame(page);
  // 施設や部隊の説明は、見出しを押すと開く
  for (const title of ["施設と罠", "部隊と魔法"]) {
    const parts = page.locator(".game-guide-rules", { has: page.locator("summary", { hasText: title }) });
    await expect(parts.locator("li").first()).toBeHidden();
    await parts.locator("summary").click();
    await expect(parts.locator("li").first()).toBeVisible();
    await expectFitsWidth(page, title);
  }
  await expect(readyButton(other)).toBeVisible();
  await readyButton(page).click();
  await readyButton(other).click();

  // 村作り：全部外すと、まだ「完成」は押せない。大砲を1つ置くと残りが減り、読み込み直しても残っている
  const item = (name: string) => page.locator(".vl-palette").getByRole("button", { name: new RegExp(name) });
  /** 横 cx・縦 cy のマスの真ん中（盤のまわりの1マスは、部隊が出てくるところ） */
  const spot = async (cx: number, cy: number) => {
    const b = (await page.locator(".vl-board").boundingBox())!;
    return [b.x + (b.width * (cx + 1.5)) / 10, b.y + (b.height * (cy + 1.5)) / 10] as const;
  };
  await button(page, "全部外す").click();
  await expect(button(page, "完成")).toBeDisabled();
  await item("大砲").click();
  await page.mouse.click(...(await spot(-1, 3)));
  await expect(item("大砲")).toContainText("×2");
  await page.mouse.click(...(await spot(0, 0)));
  await expect(item("大砲")).toContainText("×1");
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(item("大砲")).toContainText("×1");
  // 置いた大砲は、引っぱって動かせる。動いたかは、もとのマスにもう1つ置けることで確かめる
  await page.mouse.move(...(await spot(0, 0)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(0, 5)), { steps: 6 });
  await page.mouse.up();
  await expect(item("大砲")).toContainText("×1");
  await item("大砲").click();
  await page.mouse.click(...(await spot(0, 0)));
  await expect(item("大砲")).toContainText("×0");
  // 送風機は、押すたびに向きが変わる
  await item("送風機").click();
  await page.mouse.click(...(await spot(4, 6)));
  const facing = () => page.locator(".vl-board").innerHTML();
  const first = await facing();
  await page.mouse.click(...(await spot(4, 6)));
  expect(await facing()).not.toBe(first);
  await expect(item("送風機")).toContainText("×1");
  // 壁は、指でなぞると続けて置ける
  await item("壁").click();
  await expectFits(page, "村作り");
  await page.mouse.move(...(await spot(1, 1)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(6, 1)), { steps: 12 });
  await page.mouse.up();
  await expect(item("壁")).toContainText("×19");
  await button(page, "おまかせ").click();
  // 気に入った村を保存し、別の村にしてから呼び出すと、同じ村に戻る。2回押すと消える
  const panel = page.getByRole("dialog", { name: "保存した村" });
  const look = () => page.locator(".vl-board").innerHTML();
  const mine = await look();
  await button(page, "保存した村").click();
  await expect(panel.getByRole("button", { name: "前回の村を使う" })).toBeDisabled();
  await expectFits(page, "保存した村");
  for (let i = 0; i < 2; i++) await panel.getByRole("button", { name: "ここに保存" }).first().click();
  await panel.getByRole("button", { name: "閉じる" }).click();
  await button(page, "全部外す").click();
  expect(await look()).not.toBe(mine);
  await button(page, "保存した村").click();
  await panel.getByRole("button", { name: "消す", exact: true }).nth(1).click();
  await panel.getByRole("button", { name: "本当に消す" }).click();
  await expect(panel.getByRole("button", { name: "村2を使う" })).toBeDisabled();
  await panel.getByRole("button", { name: "村1を使う" }).click();
  expect(await look()).toBe(mine);
  // 施設の数が増える前に保存した村は、足りないまま開く。自分で置くと「完成」を押せる
  const hole = await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem("kazoku-game-box:village")!);
    const at = all.slots[0].indexOf(4);
    all.slots[1] = all.slots[0].map((x: number, c: number) => (c === at ? 0 : x));
    localStorage.setItem("kazoku-game-box:village", JSON.stringify(all));
    return at;
  });
  await page.reload();
  await button(page, "保存した村").click();
  await panel.getByRole("button", { name: "村2を使う" }).click();
  await expect(item("迫撃砲")).toContainText("×1");
  await expect(button(page, "完成")).toBeDisabled();
  await item("迫撃砲").click();
  await page.mouse.click(...(await spot(hole % 8, Math.floor(hole / 8))));
  await expect(item("迫撃砲")).toContainText("×0");
  await button(page, "完成").click();
  await button(other, "完成").click();

  // 部隊選び
  await expect(button(page, "出発")).toBeDisabled();
  await expectFits(page, "部隊選び");
  for (const p of [page, other]) {
    await button(p, "おまかせ").click();
    await button(p, "出発").click();
  }
  const stock = page.locator(".vl-stock button:enabled");
  await expect(stock.first()).toBeVisible({ timeout: 15_000 });

  // 戦い：時計は、誰も操作しなくても本当の時間と同じ速さで進む（どちらの画面でも）
  const from = await left(page);
  const began = Date.now();
  await page.waitForTimeout(4000);
  expect(Math.abs(from - (await left(page)) - (Date.now() - began) / 1000)).toBeLessThanOrEqual(1.6);
  expect(Math.abs((await left(page)) - (await left(other)))).toBeLessThanOrEqual(1);
  // 部隊を出すと、相手の画面の小さい自分の村にも出る
  await expect(other.locator(".vl-mini circle")).toHaveCount(0);
  await tapBoard(page, 0.5, 0.05);
  await expect(other.locator(".vl-mini circle")).toHaveCount(1);
  await expectFits(page, "戦い");
  // 完成した村は「前回の村」として、保存した村といっしょに残っている
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("kazoku-game-box:village")!));
  expect(kept.last).toEqual(kept.slots[0]);
  expect(kept.slots.slice(2)).toEqual([null, null, null]);
  expect(errors).toEqual([[], []]);
});
