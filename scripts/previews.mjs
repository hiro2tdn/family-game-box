/**
 * ゲーム選択で、ゲームのボタンに出す「ゲームの画面の絵」（public/previews/<id>.webp）を作る。
 * 一人で部屋を作ってゲームを始め（空いた席は CPU）、少し進んだところのゲームの画面を写し、縦長（3:4）に切って小さくする。
 *
 * 使い方（画面の確認と同じ、手元の部屋のサーバーを使う）：
 *   npx vite build --mode e2e
 *   npx wrangler dev --port 8787 --ip 127.0.0.1 --var E2E:1   （別の端末で動かしておく）
 *   node scripts/previews.mjs            … 全部のゲーム
 *   node scripts/previews.mjs reversi    … そのゲームだけ（いくつでも）
 * 横持ちのゲーム（landscape）は、横長の画面を写して、縦長の絵の真ん中に置く（上下は空の色）。
 * ゲームの見た目を変えたときや、ゲームを足したときに作り直す
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.PREVIEW_BASE ?? "http://127.0.0.1:8787";
const OUT = new URL("../public/previews/", import.meta.url);
/** できあがりの大きさ（ゲーム選択では真ん中を正方形に切って出す。くっきり見えるように大きめ） */
const W = 192;
const H = 256;
/** 始めてから写すまで（CPU が少し進めて、3, 2, 1 も終わるくらい） */
const WAIT = Number(process.env.PREVIEW_WAIT ?? 4500);

const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();

// ゲームの名前は、一覧のボタンから読む。id（絵のファイル名）は、選んだときの絵の src から読む
const enter = async () => {
  const res = await page.request.post(`${BASE}/api/rooms`);
  const { code } = await res.json();
  await page.goto(`${BASE}/?room=${code}`);
  await page.getByRole("button", { name: "次へ", exact: true }).waitFor({ timeout: 30_000 });
};
await enter();
const names = await page.getByRole("group", { name: "ゲーム", exact: true }).getByRole("button").locator(".game-tile-name").allInnerTexts();

const failed = [];
for (const name of names) {
  await enter();
  await page.getByRole("group", { name: "ゲーム", exact: true }).getByRole("button").filter({ has: page.locator(".game-tile-name", { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }) }).click();
  const src = await page.locator(".game-tile.is-selected .game-tile-shot").getAttribute("src");
  const id = src?.match(/previews\/(.+)\.webp$/)?.[1];
  if (!id || (only.length > 0 && !only.includes(id))) continue;
  await page.getByRole("button", { name: "次へ", exact: true }).click();
  const start = page.getByRole("button", { name: "始める", exact: true });
  await start.waitFor();
  if (await start.isDisabled()) {
    failed.push(`${name}（始められない）`);
    continue;
  }
  await start.click();
  await page.locator(".play-menu").getByRole("button", { name: "準備に戻る" }).waitFor();
  await page.waitForTimeout(WAIT);
  const wide = (await page.locator(".play.is-landscape").count()) > 0;
  let clip;
  if (wide) {
    // 横持ち：画面を横にして、ゲームの中身（人の札と下の段を除く）を全部写す
    await page.setViewportSize({ width: 600, height: 375 });
    await page.waitForTimeout(300);
    clip = await page.locator(".kit-body").evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x - 6, y: r.y, width: r.width + 12, height: r.height };
    });
  } else {
    // ゲームの画面（下のメニューより上）の真ん中を、3:4 に切って写す
    const menuTop = await page.locator(".play-menu").evaluate((e) => e.getBoundingClientRect().top);
    const height = Math.min(menuTop, (375 * H) / W);
    const y = Math.max(0, (menuTop - height) / 2);
    clip = { x: 0, y, width: 375, height };
  }
  const shot = await page.screenshot({ clip, animations: "disabled" });
  if (wide) await page.setViewportSize({ width: 375, height: 740 });
  // 小さくして webp にする（ブラウザの canvas で）
  const data = await page.evaluate(
    async ({ b64, w, h, wide }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      if (wide) {
        const dh = (img.height * w) / img.width;
        const y = (h - dh) / 2;
        // 上下の空いたところは、絵の上の端と下の端の色でぬる
        g.drawImage(img, 0, 0, img.width, 1, 0, 0, w, y + 1);
        g.drawImage(img, 0, img.height - 1, img.width, 1, 0, y + dh - 1, w, h - y - dh + 1);
        g.drawImage(img, 0, y, w, dh);
        return c.toDataURL("image/webp", 0.82).split(",")[1];
      }
      // 横幅に合わせ、縦は真ん中を使う
      const sh = (img.width * h) / w;
      g.drawImage(img, 0, Math.max(0, (img.height - sh) / 2), img.width, Math.min(sh, img.height), 0, 0, w, h);
      return c.toDataURL("image/webp", 0.82).split(",")[1];
    },
    { b64: shot.toString("base64"), w: W, h: H, wide },
  );
  writeFileSync(new URL(`${id}.webp`, OUT), Buffer.from(data, "base64"));
  console.log(`${id}\t${name}`);
}
await browser.close();
if (failed.length > 0) {
  console.error(`作れなかった：${failed.join("・")}`);
  process.exit(1);
}
