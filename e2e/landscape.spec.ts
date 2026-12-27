/**
 * 横持ちで遊ぶゲーム（GameModule の landscape。ゲームの一覧の下の欄に「横持ち」と出る）：
 * 縦長のままの画面（向きのロック）でも、自分で横を向いた画面でも、全体が横長に出て、中身とボタンが全部入り、押せること
 */
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, enterRoom, expectFitsWidth, gameTile, openSelectedGame, startButton } from "./helpers";

const GAMES = ["七並べ", "バンブー麻雀", "雪合戦"];
const SCREENS = [
  { width: 375, height: 740 },
  { width: 375, height: 553 },
  { width: 740, height: 375 },
  { width: 667, height: 320 },
  { width: 1280, height: 720 },
];

/** 横長に出ているか、はみ出しや、ほかのものに隠れたボタンがないか */
const problemsOf = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const play = document.querySelector<HTMLElement>(".play.is-landscape");
    if (!play) return ["横持ちの画面ではない"];
    if (play.offsetWidth <= play.offsetHeight) out.push("横長ではない");
    const body = play.querySelector<HTMLElement>(".kit-body")!;
    if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1)
      out.push(`中身がはみ出している ${body.scrollWidth}x${body.scrollHeight} > ${body.clientWidth}x${body.clientHeight}`);
    for (const b of play.querySelectorAll<HTMLElement>("button")) {
      if (getComputedStyle(b).visibility === "hidden") continue;
      const r = b.getBoundingClientRect();
      const name = b.getAttribute("aria-label") ?? b.textContent;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`画面の外：${name}`);
      // 手札は重なるので、見えているはずの左の端（回した画面では上の端）を見る
      const turned = innerHeight > innerWidth;
      const x = turned ? r.x + r.width / 2 : r.x + Math.min(8, r.width / 2);
      const y = turned ? r.y + Math.min(8, r.height / 2) : r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (!top || !b.contains(top)) out.push(`隠れている：${name}`);
    }
    return out;
  });

/** バンブー麻雀で、CPU が配られた牌だけであがると、局の結果の欄が盤に重なる。次の局に進んで、盤を見られるようにする */
async function closeRoundResult(page: Page) {
  const next = page.getByRole("button", { name: "次の局へ", exact: true });
  if ((await next.isVisible()) && (await next.isEnabled())) await next.click();
}

for (const name of GAMES) {
  test(`${name}は、横持ちの画面で遊べる`, async ({ page }) => {
    const errors = collectErrors(page);
    await enterRoom(page);
    await gameTile(page, name).click();
    await expect(page.locator(".lobby-dock-label")).toContainText("横持ち");
    await openSelectedGame(page);
    await startButton(page).click();
    await expect(page.locator(".play.is-landscape .kit-body")).toBeVisible();
    await page.waitForTimeout(Number(process.env.SHOT_WAIT ?? 500));
    const shot = async (what: string, s: { width: number; height: number }) => {
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${name}-${what}-${s.width}x${s.height}.png` });
    };
    for (const s of SCREENS) {
      await page.setViewportSize(s);
      await page.waitForTimeout(150);
      await shot("play", s);
      // CPU の番と重なって部品が動いている途中のことがあるので、落ち着くまで見る
      const look = async () => {
        await closeRoundResult(page);
        return problemsOf(page);
      };
      await expect.poll(look, { message: `${name} ${s.width}x${s.height}` }).toEqual([]);
      await expectFitsWidth(page, `${name} ${s.width}x${s.height}`);
    }
    // 降参すると結果が出て、「もう一度」が押せる
    await page.setViewportSize(SCREENS[0]);
    await page.getByRole("button", { name: "降参", exact: true }).click();
    await page.locator(".hand-resign").getByRole("button", { name: "はい", exact: true }).click();
    await expect(page.locator(".result-panel")).toBeVisible();
    for (const s of SCREENS) {
      await page.setViewportSize(s);
      await page.waitForTimeout(150);
      await shot("result", s);
      const inside = await page.locator(".result-panel").evaluate((e) => {
        const r = e.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      });
      expect(inside, `${name} ${s.width}x${s.height}：結果が画面に入る`).toBe(true);
    }
    await page.getByRole("button", { name: "結果を閉じる" }).click();
    await shot("closed", SCREENS[4]);
    await page.locator(".play-menu").getByRole("button", { name: /もう一度/ }).click();
    await expect(page.locator(".result-panel")).toBeHidden();
    expect(errors).toEqual([]);
  });
}
