/**
 * 合言葉ごとの部屋（docs/spec/online.md の 2.9）：同じ合言葉を入れた人どうしが同じ部屋に入る。
 * テストごとに別の合言葉を使う（同じ合言葉だと、ほかのテストと同じ部屋になる）
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectFitsWidth } from "./helpers";

const nextButton = (page: Page) => page.getByRole("button", { name: "次へ", exact: true });

/** トップで名前と合言葉を入れて、部屋（ゲーム選択）に入る */
async function enterWithKey(page: Page, name: string, key: string) {
  await page.goto("/");
  await page.getByLabel("名前", { exact: true }).fill(name);
  await page.getByLabel("合言葉", { exact: true }).fill(key);
  await page.getByRole("button", { name: "部屋に入る", exact: true }).click();
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });
}

const uniqueKey = (tag: string) => `${tag}${test.info().workerIndex}-${Date.now()}`;

test("名前と合言葉を入れるとゲーム選択に入れて、次からは聞かれない", async ({ page }) => {
  const errors = collectErrors(page);
  const key = uniqueKey("むぎお");
  await page.goto("/");

  // 合言葉を聞かれる。短すぎると入れない（入れる欄やボタンの大きさは変わらない）
  const input = page.getByLabel("合言葉", { exact: true });
  const enter = page.getByRole("button", { name: "部屋に入る", exact: true });
  await expect(input).toBeVisible();
  await expectFitsWidth(page, "合言葉");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/key.png" });
  const before = await enter.boundingBox();
  await input.fill("ねこ");
  await expect(enter).toBeDisabled();
  expect(await enter.boundingBox()).toEqual(before);

  // 入れれば、そのままゲーム選択に入る。入れた名前がゲーム選択の名前になる
  await page.getByLabel("名前", { exact: true }).fill("はなこ");
  await input.fill(key);
  await enter.click();
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByText(/部屋にいる人/)).toBeVisible();
  await expect(page.getByLabel("名前", { exact: true })).toHaveValue("はなこ");

  // 読み込み直しても、合言葉は聞かれない
  await page.reload();
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });

  // 部屋を出ると、名前と合言葉の画面に戻る（名前も合言葉も入れたまま）。そのまま押せば、また入れる
  await page.locator(".play-menu .menu-back").click();
  await page.locator(".play-menu").getByRole("button", { name: "はい", exact: true }).click();
  await expect(page.getByRole("heading", { name: "はじめに", exact: true })).toBeVisible();
  await expect(page.getByLabel("名前", { exact: true })).toHaveValue("はなこ");
  await expect(input).toHaveValue(key);
  await expectFitsWidth(page, "トップ");
  await enter.click();
  await expect(nextButton(page)).toBeEnabled({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test("同じ合言葉の人は同じ部屋、違う合言葉の人は別の部屋", async ({ browser }) => {
  const key = uniqueKey("mugio");
  const pages = await Promise.all([0, 1, 2].map(async () => (await browser.newContext()).newPage()));
  const [a, b, c] = pages;
  await enterWithKey(a, "はなこ", key);
  // 書き方が少し違っても（全角・大文字）同じ合言葉
  await enterWithKey(b, "たろう", ` ${key.toUpperCase()} `);
  await enterWithKey(c, "じろう", uniqueKey("べつ"));

  await expect(a.getByText("部屋にいる人（2人）")).toBeVisible({ timeout: 30_000 });
  await expect(b.getByText("部屋にいる人（2人）")).toBeVisible({ timeout: 30_000 });
  await expect(c.getByText("部屋にいる人（1人）")).toBeVisible({ timeout: 30_000 });
  await Promise.all(pages.map((p) => p.context().close()));
});
