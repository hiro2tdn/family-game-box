/**
 * 2人がそれぞれのスマホ（別々のブラウザ）から同じ部屋に入って、一緒に遊べるか確かめる。
 * ブラウザを分けるので、localStorage の入れかえはいらない
 */
import { expect, test } from "@playwright/test";
import { backToSelect, collectErrors, createRoom, expectFitsWidth, openSelectedGame, startButton } from "./helpers";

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

  // 1人が「始める」を押すと、2人ともゲームの画面になる（最初に選ばれているゲーム）
  await openSelectedGame(a);
  await startButton(a).click();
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
  await backToSelect(a);
  await expect(b.getByRole("button", { name: "次へ", exact: true })).toBeVisible({ timeout: 30_000 });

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
  await startButton(a).click();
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

  // ゲームの評価はゲームごとに1つ：b が「高評価」を押すと a にも押した状態で出る。a が「低評価」に変えると b もそうなる
  const rateBtn = (p: typeof a, name: string) => p.getByRole("group", { name: "このゲームの評価" }).getByRole("button", { name });
  // 前の評価が残っている（前に高評価だった）ときは、先に低評価にしておく
  if ((await rateBtn(b, "高評価").getAttribute("aria-pressed")) === "true") await rateBtn(b, "低評価").click();
  await rateBtn(b, "高評価").click();
  await expect(rateBtn(a, "高評価")).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await rateBtn(a, "低評価").click();
  for (const p of [a, b]) {
    await expect(rateBtn(p, "低評価")).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
    await expect(rateBtn(p, "高評価")).toHaveAttribute("aria-pressed", "false");
  }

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

  // 次のゲームの結果でも、前につけた評価（低評価）が出ている
  await expect(a.getByRole("button", { name: "降参", exact: true })).toBeVisible({ timeout: 30_000 });
  await a.getByRole("button", { name: "降参", exact: true }).click();
  await a.getByRole("button", { name: "はい", exact: true }).first().click();
  for (const p of [a, b]) await expect(rateBtn(p, "低評価")).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });

  expect([...errorsA, ...errorsB]).toEqual([]);
});
