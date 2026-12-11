import { expect, type Page } from "@playwright/test";

/** 見出し（legend）がちょうど name の、選ぶボタンの列 */
export const choiceGroup = (page: Page, name: string) =>
  page.locator("fieldset", { has: page.locator("legend", { hasText: new RegExp(`^${name}$`) }) });

export const startButton = (page: Page) => page.getByRole("button", { name: "始める", exact: true });

/** 2人以上のときの、ゲームのページの「準備OK」（みんなが押すと始まる） */
export const readyButton = (page: Page) => page.locator(".play-menu").getByRole("button", { name: /準備OK|待っています/ });

/** ゲーム選択の、ゲームの種類のタブ */
export const categoryTab = (page: Page, name: string) =>
  page.getByRole("group", { name: "ゲームの種類", exact: true }).getByRole("button", { name, exact: true });

/** ゲーム選択の、ゲームの一覧のボタン */
export const gameTiles = (page: Page) => page.getByRole("group", { name: "ゲーム", exact: true }).getByRole("button");

/** ゲーム選択で、選んでいるゲームの画面（説明と設定と「始める」）へ進む */
export async function openSelectedGame(page: Page) {
  await page.getByRole("button", { name: "次へ", exact: true }).click();
  await expect(startButton(page).or(readyButton(page))).toBeVisible();
}

/** ゲームの画面から、ゲームの一覧へ戻る */
export async function backToList(page: Page) {
  await page.getByRole("button", { name: "ゲーム一覧に戻る", exact: true }).click();
  await expect(page.getByRole("group", { name: "ゲームの種類", exact: true })).toBeVisible();
}

/** トップから部屋を作って、ゲーム選択（ゲームの一覧）まで進む。部屋コードを返す */
export async function createRoom(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: "部屋を作る", exact: true }).click();
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page).toHaveURL(/\?room=\d{4}/);
  return new URL(page.url()).searchParams.get("room")!;
}

/** 画面が横にはみ出していないか（スマホの幅に収まっているか） */
export async function expectFitsWidth(page: Page, what: string) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `${what}：画面の幅 ${width}px に収まっていない（${scroll}px）`).toBeLessThanOrEqual(width);
}

/** ゲーム中から「ゲーム選択に戻る」（ゲームの途中なら「はい」で確かめる） */
export async function backToSelect(page: Page) {
  await page.locator(".play-menu").getByRole("button", { name: "ゲーム選択に戻る" }).click();
  const yes = page.locator(".play-menu").getByRole("button", { name: "はい" });
  // ゲームの途中なら「はい」が出る（出るまで少しかかることがあるので、どちらかが出るまで待つ）
  const forward = startButton(page).or(readyButton(page));
  await expect(forward.or(yes)).toBeVisible();
  if (await yes.isVisible()) await yes.click();
  await expect(forward).toBeVisible();
}

/** ページで起きたエラー（例外）を集める */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
