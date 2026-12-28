/**
 * 円周率チャレンジ：2人で同時に遊べて、お互いの進み具合が見えること。「1桁ずつ答える」は、声の聞き取りをまねて（本物のマイクはテストで使えない）、一人で CPU なしで最後まで遊べることを確かめる
 */
import { expect, test } from "@playwright/test";
import { choiceGroup, collectErrors, enterRoom, gameTile, openSelectedGame, readyButton, startButton } from "./helpers";

test("円周率チャレンジの「1桁ずつ答える」は、一人で声で遊べる（CPU は入らない）", async ({ page }) => {
  await page.addInitScript(() => {
    // 押すたびに、次のことばが聞こえる。なくなったら、何も聞こえない
    const words = ["3.1415", "９二六", "おほん", "7"];
    class Fake {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const word = words.shift();
        setTimeout(() => {
          if (word) this.onresult?.({ results: [[{ transcript: word }]] });
          this.onend?.();
        }, 50);
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake });
  });
  await enterRoom(page);
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  // 「2つから選ぶ」の設定は、「1桁ずつ答える」にすると消える
  await expect(choiceGroup(page, "一度に選ぶ桁の数")).toBeVisible();
  await choiceGroup(page, "答え方").getByRole("button", { name: "1桁ずつ答える", exact: true }).click();
  await expect(choiceGroup(page, "一度に選ぶ桁の数")).toHaveCount(0);
  await expect(page.getByText("CPU")).toHaveCount(0);
  await startButton(page).click();
  // はじめは数字のボタン。マイクには、自分で変える
  await expect(page.locator(".piv-key")).toHaveCount(10);
  await page.getByRole("button", { name: "マイクで話す" }).click();
  await expect(page.locator(".piv-best")).toHaveText("最高記録0桁");
  await page.locator(".piv-mic").click();
  await expect(page.locator(".piv-count strong")).toHaveText("7");
  await expect(page.locator(".piv-hearts .is-lost")).toHaveCount(1);
  // 声が聞こえないままなら、マイクは止まる
  await expect(page.locator(".piv-mic")).toHaveText("押して話す");
  // 数字のボタンでも続けられる。3回目の間違いで終わり
  await page.getByRole("button", { name: "数字のボタンで答える" }).click();
  await page.locator(".piv-key", { hasText: "5" }).click();
  await expect(page.locator(".piv-count strong")).toHaveText("8");
  // 同じ数字を続けて素早く押しても（前の操作がサーバーから返る前でも）、2回とも数える
  await page.locator(".piv-key", { hasText: "0" }).evaluate((e: HTMLElement) => {
    e.click();
    e.click();
  });
  await expect(page.locator(".result-title")).toHaveText("ゲーム終了");
  await expect(page.locator(".pi-voice .kit-table")).toContainText("35897");
  // 声の記録とボタンの記録は別に残り、次のゲームで見える
  await expect(page.locator(".piv-mine")).toHaveText("新記録！ボタンでの最高記録 8桁");
  await page.getByRole("button", { name: "もう一度" }).click();
  await expect(page.locator(".piv-best")).toHaveText("ボタン最高8桁");
  await page.getByRole("button", { name: "マイクで話す" }).click();
  await expect(page.locator(".piv-best")).toHaveText("最高記録7桁");
  await page.getByRole("button", { name: "数字のボタンで答える" }).click();
  for (let i = 0; i < 3; i++) await page.locator(".piv-key", { hasText: "0" }).click();
  await expect(page.locator(".piv-mine")).toHaveText("ボタンでの最高記録 8桁");
});

test("円周率チャレンジの「1桁ずつ答える」は、2人で同時に進められる", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  const errors = [collectErrors(page), collectErrors(other)];
  const code = await enterRoom(page);
  await enterRoom(other, code);
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  await choiceGroup(page, "答え方").getByRole("button", { name: "1桁ずつ答える", exact: true }).click();
  await expect(choiceGroup(other, "答え方").getByRole("button", { name: "1桁ずつ答える", exact: true })).toHaveClass(/is-selected/);
  await readyButton(page).click();
  await readyButton(other).click();
  const key = (p: typeof page, d: string) => p.locator(".piv-key", { hasText: d });
  for (const p of [page, other]) {
    await expect(p.locator(".piv-key")).toHaveCount(10);
  }
  // 交互に押しても、それぞれの続きから進む
  for (const d of "141") {
    await key(page, d).click();
    await key(other, d).click();
  }
  // 途中の桁の数は、相手の画面にも出る
  await expect(page.locator(".player-chips")).toContainText("3");
  await key(other, "5").click();
  await expect(page.locator(".player-chips")).toContainText("4");
  await expect(page.locator(".piv-count strong")).toHaveText("3");
  // 先に終わった人は待ち、もう1人はそのまま続けられる
  for (let i = 0; i < 3; i++) await key(page, "0").click();
  await expect(page.getByText("ほかの人が終わるのを待っています")).toBeVisible();
  await key(other, "9").click();
  await expect(other.locator(".piv-count strong")).toHaveText("5");
  for (let i = 0; i < 3; i++) await key(other, "0").click();
  for (const p of [page, other]) {
    await expect(p.locator(".result-title")).toBeVisible();
    await expect(p.locator(".pi-voice .kit-table")).toContainText("26535");
  }
  expect(errors).toEqual([[], []]);
});

test("円周率チャレンジの「2つから選ぶ」は、お互いの進み具合がその場で見える", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  const errors = [collectErrors(page), collectErrors(other)];
  const code = await enterRoom(page);
  await enterRoom(other, code);
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  await readyButton(page).click();
  await readyButton(other).click();
  const pick = (p: typeof page, digits: string) => p.locator(".pi-choice").filter({ hasText: digits }).click();
  const score = (p: typeof page) => p.locator(".player-chip-score");
  await expect(page.locator(".pi-choice")).toHaveCount(2, { timeout: 15_000 });
  await expect(score(page)).toHaveText("0桁");
  await pick(other, "14159");
  await expect(score(page)).toHaveText("5桁");
  await pick(other, "26535");
  await expect(score(page)).toHaveText("10桁");
  await pick(page, "14159");
  await expect(score(other)).toHaveText("5桁");
  await expect(page.locator(".my-bar-score")).toHaveText("5桁");
  // まちがえて終わっても、桁の数は残る
  await page.locator(".pi-choice").filter({ hasNotText: "26535" }).click();
  await expect(page.getByText("ほかの人が終わるのを待っています")).toBeVisible();
  await expect(score(other)).toHaveText("5桁");
  await pick(other, "89793");
  await expect(score(page)).toHaveText("15桁");
  expect(errors).toEqual([[], []]);
});

test("円周率チャレンジの数字のボタンは、指が重なっても、ボタンの間を押しても数える", async ({ page }) => {
  await enterRoom(page);
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  await choiceGroup(page, "答え方").getByRole("button", { name: "1桁ずつ答える", exact: true }).click();
  await startButton(page).click();
  const center = async (d: string) => {
    const b = (await page.locator(".piv-key", { hasText: d }).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, right: b.x + b.width };
  };
  await expect(page.locator(".kit-countdown-overlay")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator(".piv-key")).toHaveCount(10);
  const [one, four] = [await center("1"), await center("4")];
  // 1 を押したまま 4 を押す
  const touch = await page.context().newCDPSession(page);
  const a = { x: one.x, y: one.y, id: 0 };
  const b = { x: four.x, y: four.y, id: 1 };
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a, b] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator(".piv-count strong")).toHaveText("2");
  // 1 のすぐ右の、ボタンの間
  await page.touchscreen.tap(one.right + 2, one.y);
  await expect(page.locator(".piv-count strong")).toHaveText("3");
  await expect(page.locator(".piv-hearts .is-lost")).toHaveCount(0);
});
