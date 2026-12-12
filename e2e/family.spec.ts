/**
 * 家族の合言葉（docs/spec/online.md の 2.9）：合言葉を知らない人は部屋に入れない。
 * 手元のサーバーには合言葉を設定していないので、合言葉を確かめるところ（/api/auth）だけ、
 * 合言葉が「むぎお」のサーバーのふりをする
 */
import { expect, test } from "@playwright/test";
import { collectErrors, expectFitsWidth, newRoomCode } from "./helpers";

test("名前と合言葉を入れるとゲーム選択に入れて、次からは聞かれない", async ({ page }) => {
  const errors = collectErrors(page);
  await page.route("**/api/auth", (route) => {
    const key = decodeURIComponent(route.request().headers()["x-family-key"] ?? "");
    return route.fulfill({ status: key === "むぎお" ? 204 : 401 });
  });
  const code = newRoomCode();
  await page.goto(`/?room=${code}`);

  // 合言葉を聞かれる。違うと入れない（入れる欄やボタンの大きさは変わらない）
  const input = page.getByLabel("合言葉", { exact: true });
  const enter = page.getByRole("button", { name: "部屋に入る", exact: true });
  await expect(input).toBeVisible();
  await expectFitsWidth(page, "合言葉");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/key.png" });
  const before = await enter.boundingBox();
  await input.fill("ねこ");
  await enter.click();
  await expect(page.getByRole("alert")).toHaveText("合言葉が違います");
  expect(await enter.boundingBox()).toEqual(before);

  // 合っていれば、そのままゲーム選択に入る。入れた名前がゲーム選択の名前になる
  await page.getByLabel("名前", { exact: true }).fill("はなこ");
  await input.fill("むぎお");
  await enter.click();
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByText(/部屋にいる人/)).toBeVisible();
  await expect(page.getByLabel("名前", { exact: true })).toHaveValue("はなこ");

  // 読み込み直しても、合言葉は聞かれない
  await page.reload();
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });

  // 部屋を出ると、名前と合言葉の画面に戻る（名前は入れたまま）。合言葉を入れれば、また入れる
  await page.locator(".play-menu .menu-back").click();
  await page.locator(".play-menu").getByRole("button", { name: "はい", exact: true }).click();
  await expect(page.getByRole("heading", { name: "はじめに", exact: true })).toBeVisible();
  await expect(page.getByLabel("名前", { exact: true })).toHaveValue("はなこ");
  await expectFitsWidth(page, "トップ");
  await input.fill("むぎお");
  await enter.click();
  await expect(page.getByRole("button", { name: "次へ", exact: true })).toBeEnabled({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
