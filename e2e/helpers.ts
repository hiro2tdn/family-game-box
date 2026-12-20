import { expect, type Page } from "@playwright/test";

/** 見出し（legend）がちょうど name の、選ぶボタンの列 */
export const choiceGroup = (page: Page, name: string) =>
  page.locator("fieldset", { has: page.locator("legend", { hasText: new RegExp(`^${name}$`) }) });

export const startButton = (page: Page) => page.getByRole("button", { name: "始める", exact: true });

/** 2人以上のときの、ゲームのページの「準備OK」（みんなが押すと始まる） */
export const readyButton = (page: Page) => page.locator(".play-menu").getByRole("button", { name: /準備OK|待っています/ });

/** ゲーム選択の、ゲームの一覧（全部のゲーム。種類のタブはない） */
export const gameList = (page: Page) => page.getByRole("group", { name: "ゲーム", exact: true });

/** ゲーム選択の、ゲームの一覧のボタン */
export const gameTiles = (page: Page) => gameList(page).getByRole("button");

/** ゲーム選択の、その名前のゲームのボタン */
export const gameTile = (page: Page, name: string) => gameTiles(page).filter({ has: page.locator(".game-tile-name").getByText(name, { exact: true }) });

/**
 * 全部のゲームを確かめるテストで、part 番目（parts 個に分けたうちの）が受け持つゲームの名前（一覧の順で、parts 個おき）。
 * 環境変数 E2E_GAMES（名前を「,」で区切る）があれば、そのゲームだけ（足したゲームだけを先に試すとき）
 */
export async function gamesOfPart(page: Page, part: number, parts: number): Promise<string[]> {
  const only = process.env.E2E_GAMES?.split(",").map((s) => s.trim()).filter(Boolean);
  const names = await gameList(page).locator(".game-tile-name").allInnerTexts();
  expect(names.length).toBeGreaterThan(0);
  return names.filter((name, i) => i % parts === part && (!only || only.includes(name)));
}

/** ゲーム選択で、選んでいるゲームの画面（説明と設定と「始める」）へ進む */
export async function openSelectedGame(page: Page) {
  await page.getByRole("button", { name: "次へ", exact: true }).click();
  await expect(startButton(page).or(readyButton(page))).toBeVisible();
}

/** ゲームの画面から、ゲームの一覧へ戻る */
export async function backToList(page: Page) {
  await page.getByRole("button", { name: "ゲーム選択に戻る", exact: true }).click();
  await expect(gameList(page)).toBeVisible();
}

/** テスト用の新しい部屋を作る（部屋コードを返す。テストごとに別の部屋） */
export async function newRoom(page: Page): Promise<string> {
  const res = await page.request.post("/api/rooms");
  expect(res.ok()).toBe(true);
  const { code } = (await res.json()) as { code: string };
  return code;
}

/**
 * テスト用の部屋に入って、ゲーム選択（ゲームの一覧）まで進む。部屋コードを返す。
 * code がなければ新しい部屋を作る。入るのは招待リンク（/?room=K7M2QX）から
 */
export async function enterRoom(page: Page, code?: string): Promise<string> {
  const room = code ?? (await newRoom(page));
  await page.goto(`/?room=${room}`);
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page).toHaveURL(new RegExp(`\\?room=${room}$`));
  return room;
}

/** 画面が横にはみ出していないか（スマホの幅に収まっているか） */
export async function expectFitsWidth(page: Page, what: string) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `${what}：画面の幅 ${width}px に収まっていない（${scroll}px）`).toBeLessThanOrEqual(width);
}

/** ゲーム中から「準備に戻る」（ゲームの途中なら「はい」で確かめる）。そのゲームのページ（設定と「始める」）に戻る */
export async function backToSetup(page: Page) {
  await page.locator(".play-menu").getByRole("button", { name: "準備に戻る" }).click();
  const yes = page.locator(".play-menu").getByRole("button", { name: "はい" });
  // ゲームの途中なら「はい」が出る（出るまで少しかかることがあるので、どちらかが出るまで待つ）
  const setup = startButton(page).or(readyButton(page));
  await expect(setup.or(yes)).toBeVisible();
  if (await yes.isVisible()) await yes.click();
  await expect(setup).toBeVisible();
  await expect(page.locator(".play-menu").getByRole("button", { name: "ゲーム選択に戻る", exact: true })).toBeVisible();
}

/** ゲーム中から、ゲームの一覧まで戻る（「準備に戻る」→「ゲーム選択に戻る」） */
export async function backToSelect(page: Page) {
  await backToSetup(page);
  await backToList(page);
}

/** ページで起きたエラー（例外）を集める */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
