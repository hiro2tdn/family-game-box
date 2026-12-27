/** お絵かきのゲーム：指でなぞった線がかけて、送れるか（usePen） */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { collectErrors, enterRoom, gameTile, openSelectedGame, readyButton, startButton } from "./helpers";

async function start(page: Page, name: string) {
  await enterRoom(page);
  await gameTile(page, name).click();
  await openSelectedGame(page);
  await startButton(page).click();
}

/** 紙の上をなぞって、指をはなす */
async function drag(page: Page, paper: Locator) {
  const b = (await paper.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.6, { steps: 8 });
  await page.mouse.up();
}

test("お絵かきスパイ：線をかいて、かきなおして、送れる", async ({ page }) => {
  const errors = collectErrors(page);
  await start(page, "お絵かきスパイ");
  const paper = page.locator(".fa-paper.can");
  await expect(paper).toBeVisible({ timeout: 60_000 });
  const pending = page.locator(".fa-line.is-pending");
  await drag(page, paper);
  await expect(pending).toHaveAttribute("d", /^M\d+ \d+( L\d+ \d+){5,}$/);
  await page.getByRole("button", { name: "かきなおす" }).click();
  await expect(pending).toHaveCount(0);
  const before = await page.locator(".fa-line").count();
  await drag(page, paper);
  await page.getByRole("button", { name: "この線でOK" }).click();
  await expect(pending).toHaveCount(0);
  await expect.poll(() => page.locator(".fa-line").count()).toBeGreaterThan(before);
  expect(errors).toEqual([]);
});

test("お絵かきクイズ：指をはなすと、線が送られて、相手にも見える", async ({ browser }) => {
  // CPU の席ができないよう、一番少ない人数の3人で遊ぶ（CPU がすぐ答えると、かく前に番が終わる）
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext()));
  const pages = await Promise.all(contexts.map((c) => c.newPage()));
  const errors = pages.map(collectErrors);
  const room = await enterRoom(pages[0]);
  for (const p of pages.slice(1)) await enterRoom(p, room);
  await gameTile(pages[0], "お絵かきクイズ").click();
  await openSelectedGame(pages[0]);
  for (const p of pages) await readyButton(p).click();
  // だれがかくかは、始まるたびに変わる
  const can = (p: Page) => p.locator(".dq-paper.can");
  let drawer = pages[0];
  await expect(async () => {
    const turns = await Promise.all(pages.map((p) => can(p).count()));
    expect(turns).toContain(1);
    drawer = pages[turns.indexOf(1)];
  }).toPass({ timeout: 20_000 });
  await drag(drawer, can(drawer));
  // かく人にも、相手（送られた線。ゴーストでない）にも、同じ線が1本
  for (const p of pages) {
    const line = p.locator(".dq-line-path:not(.is-ghost)");
    await expect(line).toHaveCount(1);
    await expect(line).toHaveAttribute("d", /^M\d+ \d+( L\d+ \d+){5,}$/);
  }
  expect(errors.flat()).toEqual([]);
  await Promise.all(contexts.map((c) => c.close()));
});
