import { expect, type Page } from "@playwright/test";

/** 見出し（legend）がちょうど name の、えらぶボタンの列 */
export const choiceGroup = (page: Page, name: string) =>
  page.locator("fieldset", { has: page.locator("legend", { hasText: new RegExp(`^${name}$`) }) });

export const startButton = (page: Page) => page.getByRole("button", { name: "始める", exact: true });

/** トップから部屋を作って、ゲーム選択まで進む。部屋コードを返す */
export async function createRoom(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: "部屋を作る", exact: true }).click();
  await expect(startButton(page)).toBeVisible({ timeout: 30_000 });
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
  if (await yes.isVisible()) await yes.click();
  await expect(startButton(page)).toBeVisible();
}

/** ページで起きたエラー（例外）を集める */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
