/**
 * 2人がそれぞれのスマホ（別々のブラウザ）から同じ部屋に入って、一緒に遊べるか確かめる。
 * ブラウザを分けるので、localStorage の入れかえはいらない
 */
import { expect, test } from "@playwright/test";
import { backToSelect, collectErrors, createRoom, expectFitsWidth, openSelectedGame, readyButton } from "./helpers";

test("2人で同じ部屋に入り、一緒に始めて、そろってゲーム選択に戻れる", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errorsA = collectErrors(a);
  const errorsB = collectErrors(b);

  const code = await createRoom(a);
  // あとから入る人は、トップの「遊んでいる部屋」から選ぶ
  await b.goto("/");
  await b.getByRole("button", { name: new RegExp(`部屋 ${code}`) }).click();
  await expect(b.getByRole("button", { name: "次へ", exact: true })).toBeVisible({ timeout: 30_000 });

  // 名前を入れると、相手の画面にも出る
  await b.getByLabel("名前", { exact: true }).fill("はなこ");
  await b.getByLabel("名前", { exact: true }).press("Enter");
  await expect(a.getByText("はなこ")).toBeVisible({ timeout: 30_000 });

  // 2人以上のときは「始める」ではなく「準備OK」。1人が押しただけでは始まらず、待っている数が出る
  await openSelectedGame(a);
  await readyButton(a).click();
  await expect(readyButton(a)).toHaveAccessibleName("待っています 1/2");
  await expect(readyButton(a)).toBeDisabled();
  await expectFitsWidth(a, "準備OKを押した後");
  // ゲームのページでもスタンプを送れる。相手がゲームのページを開くと、準備OKの人とスタンプが見える
  await a.getByRole("region", { name: "準備" }).getByRole("button", { name: "よろしく！" }).click();
  await expect(b.locator(".member-dot.is-ready")).toHaveCount(1, { timeout: 30_000 });
  await openSelectedGame(b);
  const readyList = b.getByRole("list", { name: "準備OKの人" });
  await expect(readyList.locator("li.is-yes")).toHaveCount(1);
  await expect(readyList).toContainText("よろしく！");
  await expectFitsWidth(b, "準備の欄");
  if (process.env.SHOT) await b.screenshot({ path: process.env.SHOT + "/ready.png" });
  // みんなが「準備OK」を押すと、2人ともゲームの画面になる（最初に選ばれているゲーム）
  await readyButton(b).click();
  for (const p of [a, b]) {
    await expect(p.locator(".play-menu").getByText("ゲーム選択に戻る")).toBeVisible({ timeout: 30_000 });
  }

  // ゲームの途中で「やり直す」→「はい」で、2人とも同じゲームを最初から。押していない人には、誰がやり直したかが出る
  await expectFitsWidth(b, "ゲーム中の下のメニュー");
  if (process.env.SHOT) await b.screenshot({ path: process.env.SHOT + "/playing.png" });
  await b.locator(".play-menu").getByRole("button", { name: "やり直す" }).click();
  await expect(b.locator(".play-menu")).toContainText("最初からやり直す？");
  await b.locator(".play-menu").getByRole("button", { name: "はい", exact: true }).click();
  await expect(a.locator(".toast-info")).toContainText("はなこがゲームをやり直しました", { timeout: 30_000 });
  for (const p of [a, b]) await expect(p.locator(".play-menu").getByRole("button", { name: "やり直す" })).toBeVisible();

  // 「ゲーム選択に戻る」で、2人ともゲーム選択に戻る
  // （2人ともゲームのページを開いていたので、ゲームのページに戻る。「準備OK」はまた押す前の状態）
  await backToSelect(a);
  await expect(readyButton(b)).toHaveAccessibleName("準備OK", { timeout: 30_000 });
  await expect(readyButton(b)).toBeEnabled();

  expect([...errorsA, ...errorsB]).toEqual([]);
});

test("2人で遊んで降参すると、盤の下に結果が出て、そろって「もう一度」で次のゲームになる", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errorsA = collectErrors(a);
  const errorsB = collectErrors(b);

  const code = await createRoom(a);
  await b.goto("/");
  await b.getByRole("button", { name: new RegExp(`部屋 ${code}`) }).click();
  await expect(b.getByRole("button", { name: "次へ", exact: true })).toBeVisible({ timeout: 30_000 });
  await b.getByLabel("名前", { exact: true }).fill("はなこ");
  await b.getByLabel("名前", { exact: true }).press("Enter");
  await expect(a.getByText("はなこ")).toBeVisible({ timeout: 30_000 });

  await openSelectedGame(a);
  await openSelectedGame(b);
  // いいねはゲームごとに1つ：b がハートを押すと a にもついた状態で出る。a が押すと二人とも外れる
  const heart = (p: typeof a) => p.locator(".game-guide").getByRole("button", { name: "いいね" });
  if ((await heart(b).getAttribute("aria-pressed")) === "true") await heart(b).click();
  await expect(heart(a)).toHaveAttribute("aria-pressed", "false", { timeout: 30_000 });
  await heart(b).click();
  await expect(heart(a)).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await heart(a).click();
  for (const p of [a, b]) await expect(heart(p)).toHaveAttribute("aria-pressed", "false", { timeout: 30_000 });
  await readyButton(a).click();
  await readyButton(b).click();
  for (const p of [a, b]) await expect(p.locator(".play-menu").getByText("ゲーム選択に戻る")).toBeVisible({ timeout: 30_000 });

  // 盤の大きさ（結果が出ても変わらない）
  const boardBox = async (p: typeof a) => (await p.locator(".board-area").boundingBox())!;
  const before = await boardBox(a);

  await a.getByRole("button", { name: "降参", exact: true }).click();
  await a.getByRole("button", { name: "はい", exact: true }).first().click();

  // 結果は盤の下の欄の位置に重なって出る（「画面を見る」の切り替えはない）
  for (const p of [a, b]) {
    const result = p.getByRole("region", { name: "結果" });
    await expect(result).toBeVisible({ timeout: 30_000 });
    await expect(p.locator(".player-info .result-panel")).toBeVisible();
    await expect(p.getByRole("button", { name: "画面を見る" })).toHaveCount(0);
    await expectFitsWidth(p, "結果");
  }
  await expect(b.getByRole("region", { name: "結果" })).toContainText("はなこの勝ち");
  expect(await boardBox(a)).toEqual(before);

  // 結果は閉じると1行になり、また開ける（盤の大きさはそのまま）
  await a.getByRole("button", { name: "結果を閉じる" }).click();
  await expect(a.getByRole("button", { name: "結果を開く" })).toBeVisible();
  // 「もう一度」は結果の欄ではなく、下のメニューの右（左の「ゲーム選択に戻る」と並ぶ）
  await expect(a.locator(".play-menu").getByRole("button", { name: /もう一度/ })).toBeVisible();
  await expect(a.locator(".play-menu").getByText("ゲーム選択に戻る")).toBeVisible();
  expect(await boardBox(a)).toEqual(before);
  await a.getByRole("button", { name: "結果を開く" }).click();
  await expect(a.getByRole("button", { name: "結果を閉じる" })).toBeVisible();

  await a.locator(".play-menu").getByRole("button", { name: /もう一度/ }).click();
  await expect(a.locator(".play-menu").getByRole("button", { name: /待っています 1\/2/ })).toBeVisible();
  await expectFitsWidth(a, "もう一度を押した後");
  await b.locator(".play-menu").getByRole("button", { name: /もう一度/ }).click();
  for (const p of [a, b]) await expect(p.getByRole("region", { name: "結果" })).toHaveCount(0, { timeout: 30_000 });

  expect([...errorsA, ...errorsB]).toEqual([]);
});
