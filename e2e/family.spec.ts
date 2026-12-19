/**
 * 部屋コードと招待リンク（docs/spec/online.md の 2.9）：トップで部屋を作ると、その部屋に入る。
 * 招待リンクを開くか部屋コードを入れた人は、同じ部屋に入る。作られていない部屋コードでは入れない
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectFitsWidth } from "./helpers";

const nextButton = (page: Page) => page.getByRole("button", { name: "次へ", exact: true });
const codeInput = (page: Page) => page.getByLabel("部屋コード（招待された人）", { exact: true });
const roomCodeOf = async (page: Page) => (await page.getByLabel("部屋コード", { exact: true }).textContent()) ?? "";

test("部屋を作るとゲーム選択に入り、次からはすぐその部屋に入る", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "はじめに", exact: true })).toBeVisible();
  await expectFitsWidth(page, "トップ");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/top.png" });

  // 部屋コードは形が合うまで入れない
  const join = page.getByRole("button", { name: "部屋に入る", exact: true });
  await codeInput(page).fill("ABC");
  await expect(join).toBeDisabled();

  // 名前を入れて部屋を作ると、そのままゲーム選択に入る。部屋コードが見えて、アドレスは招待リンクと同じ
  await page.getByLabel("名前", { exact: true }).fill("はなこ");
  await page.getByRole("button", { name: "部屋を作る", exact: true }).click();
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByLabel("名前", { exact: true })).toHaveValue("はなこ");
  const code = await roomCodeOf(page);
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  await expect(page).toHaveURL(new RegExp(`\\?room=${code}$`));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/lobby.png" });

  // サイトを開き直しても、同じ部屋に入る
  await page.goto("/");
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });
  expect(await roomCodeOf(page)).toBe(code);

  // 部屋を出るとトップに戻り、部屋コードの欄に今の部屋が入っている。そのまま押せば、また入れる
  await page.locator(".play-menu .menu-back").click();
  await page.locator(".play-menu").getByRole("button", { name: "はい", exact: true }).click();
  await expect(page.getByRole("heading", { name: "はじめに", exact: true })).toBeVisible();
  await expect(codeInput(page)).toHaveValue(code);
  await join.click();
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test("招待リンクや部屋コードで同じ部屋に入る。作られていない部屋コードでは入れない", async ({ browser }) => {
  const pages = await Promise.all([0, 1, 2].map(async () => (await browser.newContext()).newPage()));
  const [a, b, c] = pages;
  await a.goto("/");
  await a.getByRole("button", { name: "部屋を作る", exact: true }).click();
  await expect(nextButton(a)).toBeEnabled({ timeout: 30_000 });
  const code = await roomCodeOf(a);

  // 招待リンクを開いた人は、すぐ同じ部屋に入る
  await b.goto(`/?room=${code}`);
  await expect(nextButton(b)).toBeEnabled({ timeout: 30_000 });

  // 部屋コードを入れた人も（小文字・空白があってもよい）
  await c.goto("/");
  await codeInput(c).fill(` ${code.toLowerCase()} `);
  await c.getByRole("button", { name: "部屋に入る", exact: true }).click();
  await expect(nextButton(c)).toBeEnabled({ timeout: 30_000 });
  for (const p of pages) await expect(p.getByText("部屋にいる人（3人）")).toBeVisible({ timeout: 30_000 });
  await Promise.all(pages.map((p) => p.context().close()));
});

test("作られていない部屋コードでは入れず、トップに戻れる", async ({ page }) => {
  // 作られた部屋とたまたま同じにならないように、まぎらわしくない文字だけの決まったコードを使う（作られる確率は約10億分の1）
  await page.goto("/?room=ZZZZ22");
  await expect(page.getByText("部屋が見つかりません。部屋コードを確かめてください")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "トップに戻る" }).first().click();
  await expect(page.getByRole("heading", { name: "はじめに", exact: true })).toBeVisible();
  // 覚えないので、開き直してもトップのまま
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "はじめに", exact: true })).toBeVisible();
});
