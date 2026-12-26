import { expect, test, type Locator } from "@playwright/test";
import { collectErrors, enterRoom, expectFitsWidth, gameList } from "./helpers";

/** 顔の絵の中身（属性の並びは描き方の順で変わるので、名前の順にそろえて比べる） */
const pictureOf = (avatar: Locator) =>
  avatar.evaluate((svg) =>
    [...svg.querySelectorAll("*")].map((e) => [e.tagName, ...[...e.attributes].map((a) => `${a.name}=${a.value}`).sort()].join(" ")).join("\n"),
  );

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
  const picture = await pictureOf(open.locator(".avatar"));
  const seen = () => pictureOf(b.locator(".member-chip:not(.is-me) .avatar"));
  await expect.poll(seen, { timeout: 30_000 }).toBe(picture);

  await a.reload();
  await expect(open).toBeVisible({ timeout: 30_000 });
  expect(await pictureOf(open.locator(".avatar"))).toBe(picture);

  // スマホの「戻る」では、部屋を出ずに、見た目を作る画面だけを閉じる
  await open.click();
  await expect(editor).toBeVisible();
  await a.goBack();
  await expect(editor).toBeHidden();
  await expect(gameList(a)).toBeVisible();
  expect(errors).toEqual([]);
});

test("トップ画面で作った見た目が、部屋でも使われる。「戻る」では作る画面だけを閉じる", async ({ page }) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "見た目を変える" });
  const editor = page.getByRole("dialog", { name: "見た目を作る" });
  await open.click();
  await page.goBack();
  await expect(editor).toBeHidden();
  await expect(page.getByRole("button", { name: "部屋を作る" })).toBeVisible();

  await open.click();
  await editor.getByRole("button", { name: "小物" }).click();
  await editor.getByRole("button", { name: "帽子 6", exact: true }).click();
  await expectFitsWidth(page, "トップの、見た目を作る画面");
  await editor.getByRole("button", { name: "できた" }).click();
  await expect(editor).toBeHidden();
  const picture = await pictureOf(open.locator(".avatar"));
  await page.getByRole("button", { name: "部屋を作る" }).click();
  await expect(gameList(page)).toBeVisible({ timeout: 30_000 });
  expect(await pictureOf(open.locator(".avatar"))).toBe(picture);
});
