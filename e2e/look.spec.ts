import { expect, test } from "@playwright/test";
import { collectErrors, enterRoom, expectFitsWidth, gameList } from "./helpers";

test("見た目を作ると、相手の画面にも出て、読み込み直しても残る", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors = collectErrors(a);
  const code = await enterRoom(a);
  await enterRoom(b, code);

  const open = a.getByRole("button", { name: "見た目を変える" });
  await open.click();
  const editor = a.getByRole("dialog", { name: "見た目を作る" });
  await editor.getByRole("button", { name: "小物" }).click();
  for (const part of ["帽子 6", "帽子の色 3", "メガネ 4"]) {
    await editor.getByRole("button", { name: part, exact: true }).click();
    await expect(editor.getByRole("button", { name: part, exact: true })).toHaveAttribute("aria-pressed", "true");
  }
  await expectFitsWidth(a, "見た目を作る画面");
  await editor.getByRole("button", { name: "できた" }).click();
  await expect(editor).toBeHidden();

  // 自分の画面の顔と同じ絵が、相手の「部屋にいる人」に出る
  const picture = await open.locator(".avatar").innerHTML();
  const seen = () => b.locator(".member-chip:not(.is-me) .avatar").innerHTML();
  await expect.poll(seen, { timeout: 30_000 }).toBe(picture);

  await a.reload();
  await expect(open).toBeVisible({ timeout: 30_000 });
  expect(await open.locator(".avatar").innerHTML()).toBe(picture);

  // スマホの「戻る」では、部屋を出ずに、見た目を作る画面だけを閉じる
  await open.click();
  await expect(editor).toBeVisible();
  await a.goBack();
  await expect(editor).toBeHidden();
  await expect(gameList(a)).toBeVisible();
  expect(errors).toEqual([]);
});
