import { expect, test, type Page } from "@playwright/test";
import { CATEGORIES, GROUPS } from "../src/platform/types";

/** 見出し（legend）がちょうど name の、選ぶボタンの列 */
export const choiceGroup = (page: Page, name: string) =>
  page.locator("fieldset", { has: page.locator("legend", { hasText: new RegExp(`^${name}$`) }) });

export const startButton = (page: Page) => page.getByRole("button", { name: "始める", exact: true });

/** 2人以上のときの、ゲームのページの「準備OK」（みんなが押すと始まる） */
export const readyButton = (page: Page) => page.locator(".play-menu").getByRole("button", { name: /準備OK|待っています/ });

/** ゲーム選択の、ゲームのグループ（定番・世界の遊び・オリジナル）か種類（オリジナルの中）のタブ */
export const categoryTab = (page: Page, name: string) =>
  page.getByRole("group", { name: "ゲームの種類", exact: true }).getByRole("button", { name, exact: true });

/** ゲーム選択で、その種類のゲームの一覧を開く（オリジナルの中の種類なら、先に「オリジナル」を押す） */
export async function openCategory(page: Page, category: (typeof CATEGORIES)[number]) {
  const group = GROUPS.find((g) => g.id === category.group)!;
  await categoryTab(page, group.name).click();
  if (CATEGORIES.filter((c) => c.group === group.id).length > 1) await categoryTab(page, category.name).click();
  await expect(categoryTab(page, category.name)).toHaveAttribute("aria-pressed", "true");
}

/** ゲーム選択の、ゲームの一覧のボタン */
export const gameTiles = (page: Page) => page.getByRole("group", { name: "ゲーム", exact: true }).getByRole("button");

/** ゲーム選択で、選んでいるゲームの画面（説明と設定と「始める」）へ進む */
export async function openSelectedGame(page: Page) {
  await page.getByRole("button", { name: "次へ", exact: true }).click();
  await expect(startButton(page).or(readyButton(page))).toBeVisible();
}

/** ゲームの画面から、ゲームの一覧へ戻る */
export async function backToList(page: Page) {
  await page.getByRole("button", { name: "ゲーム選択に戻る", exact: true }).click();
  await expect(page.getByRole("group", { name: "ゲームの種類", exact: true })).toBeVisible();
}

let roomCount = 0;
/**
 * テストごとに別の部屋（1000〜9999）。同時に動くテスト同士、続けて動かしたとき（手元）の前の回と重ならないようにする。
 * E2E_RUN は playwright.config.ts が回ごとに決める
 */
export function newRoomCode(): string {
  const run = Math.floor(Number(process.env.E2E_RUN ?? 0) / 1000);
  return String(1000 + ((run * 37 + test.info().workerIndex * 500 + roomCount++) % 9000));
}

/**
 * テスト用の部屋に入って、ゲーム選択（ゲームの一覧）まで進む。部屋コードを返す。
 * いつもは家族の部屋1つだけだが、画面の確認（vite build --mode e2e）のときだけ ?room=1234 で別の部屋に入れる
 */
export async function enterRoom(page: Page, code = newRoomCode()): Promise<string> {
  await page.goto(`/?room=${code}`);
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page).toHaveURL(new RegExp(`\\?room=${code}$`));
  return code;
}

/** 画面が横にはみ出していないか（スマホの幅に収まっているか） */
export async function expectFitsWidth(page: Page, what: string) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `${what}：画面の幅 ${width}px に収まっていない（${scroll}px）`).toBeLessThanOrEqual(width);
}

/** ゲーム中から「ゲーム選択に戻る」（ゲームの途中なら「はい」で確かめる）。ゲームの一覧に戻る */
export async function backToSelect(page: Page) {
  await page.locator(".play-menu").getByRole("button", { name: "ゲーム選択に戻る" }).click();
  const yes = page.locator(".play-menu").getByRole("button", { name: "はい" });
  // ゲームの途中なら「はい」が出る（出るまで少しかかることがあるので、どちらかが出るまで待つ）
  const list = page.getByRole("group", { name: "ゲームの種類", exact: true });
  await expect(list.or(yes)).toBeVisible();
  if (await yes.isVisible()) await yes.click();
  await expect(list).toBeVisible();
}

/** ページで起きたエラー（例外）を集める */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
