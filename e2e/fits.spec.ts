/**
 * 4人で遊ぶと縦に長くなるゲームや、盤を画面いっぱいに大きくするゲームで、背の低いスマホでも中身とボタンが全部入ること
 * （中身の欄 .kit-body が縦にスクロールしない）
 */
import { expect, test, type Page } from "@playwright/test";
import { choiceGroup, enterRoom, gameTile, openSelectedGame, startButton } from "./helpers";

const HEIGHTS = [740, 667, 600, 553];

async function startWith4(page: Page, name: string) {
  await enterRoom(page);
  await gameTile(page, name).click();
  await openSelectedGame(page);
  await choiceGroup(page, "CPU").getByRole("button", { name: "3人", exact: true }).click();
  await startButton(page).click();
}

async function expectFits(page: Page, what: string) {
  for (const height of HEIGHTS) {
    await page.setViewportSize({ width: 375, height });
    await page.waitForTimeout(150);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${what}-${height}.png` });
    const over = await page.locator(".kit-body").evaluate((e) => Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth));
    expect(over, `${what}：高さ ${height}px で中身がはみ出している`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 375, height: HEIGHTS[0] });
}

test("数字オークションは、2ラウンド目からも数字のボタンが全部見える", async ({ page }) => {
  await startWith4(page, "数字オークション");
  await expectFits(page, "auction-1");
  await page.locator(".rd-choices .kit-btn").nth(5).click();
  await expect(page.locator(".rd-last")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".rd-choices .kit-btn")).toHaveCount(14);
  await expectFits(page, "auction-2");
});

test("ひみつの1枚は、4人でも「出す」のボタンが全部見える", async ({ page }) => {
  await startWith4(page, "ひみつの1枚");
  // 自分の番か、回の終わりの「次へ」を待つ（自分の番の前にアウトになることがある）
  const next = page.locator(".oc-go:enabled");
  const card = page.locator(".oc-slot.can");
  await expect(card.or(next).first()).toBeVisible({ timeout: 60_000 });
  if (await card.count()) await card.first().click();
  await expectFits(page, "onecard");
});

/** 盤の大きさを「残りの高さいっぱい」で決めているゲーム（ほかの段が増えたら、はみ出して分かる） */
const FILLED = [
  ["船探し", "battleship"],
  ["ブロック陣取り", "blocks"],
  ["カーリング", "curling"],
  ["ヘックス", "hex"],
  ["絵合わせかるた", "karuta"],
  ["連鎖ドロップ", "rensa"],
  ["村攻めバトル", "village"],
  ["だまって数ならべ", "silent"],
  ["ぴったり10秒", "stopwatch"],
  ["円周率チャレンジ", "pi"],
  ["パンケーキタワー", "pancake"],
  ["たけのこニョッキ", "takenoko"],
  ["ドロボウを探せ", "thief"],
  ["ことばスパイ", "wordwolf"],
  ["だれでしょう？", "whoisit"],
  ["ダウト", "cheat"],
  ["大富豪", "climb"],
  ["言葉なぞり", "nazori"],
  ["お絵かきクイズ", "drawquiz"],
  ["お絵かきスパイ", "fakeartist"],
  ["いい子わるい子", "goodbad"],
] as const;

for (const [name, id] of FILLED) {
  test(`${name}は、盤を大きくしても全部入る`, async ({ page }) => {
    await enterRoom(page);
    await gameTile(page, name).click();
    await openSelectedGame(page);
    await startButton(page).click();
    await expect(page.locator(".kit-body")).toBeVisible();
    await expect(page.locator(".kit-countdown-overlay")).toHaveCount(0, { timeout: 15_000 });
    await expectFits(page, id);
  });
}

for (const [name, id] of [["列カード", "rowcards"], ["回転ずし", "sushi"]] as const) {
  test(`${name}は、4人で2ラウンド目からも、選ぶボタンが全部見える`, async ({ page }) => {
    await startWith4(page, name);
    await page.locator(".rd-choices .kit-btn").first().click();
    await expect(page.locator(".rd-last")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".rd-choices .kit-btn").first()).toBeEnabled({ timeout: 30_000 });
    await expectFits(page, id);
  });
}

test("早出しは、4人でも自分のカードが全部見える", async ({ page }) => {
  await startWith4(page, "早出し");
  await expect(page.locator(".qs-others.is-many")).toBeVisible();
  await expectFits(page, "quickshed");
});

test("円周率チャレンジは、10桁ずつでも全部入る", async ({ page }) => {
  await enterRoom(page);
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  await page.getByRole("button", { name: "10桁ずつ", exact: true }).click();
  await startButton(page).click();
  await expect(page.locator(".pi-choice")).toHaveCount(2, { timeout: 15_000 });
  await expectFits(page, "pi-10");
});

test("円周率チャレンジは、「1桁ずつ答える」のマイクでも数字のボタンでも全部入る", async ({ page }) => {
  await enterRoom(page);
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  await choiceGroup(page, "答え方").getByRole("button", { name: "1桁ずつ答える", exact: true }).click();
  await startButton(page).click();
  await expect(page.locator(".pi-voice")).toBeVisible();
  await expect(page.locator(".kit-countdown-overlay")).toHaveCount(0, { timeout: 15_000 });
  await expectFits(page, "pi-voice");
  await page.locator(".piv-swap").click();
  await expectFits(page, "pi-voice-swapped");
});
