/** 小さすぎる文字がないこと（docs/spec/module.md 2.1）：CSS の文字の大きさは、ゲーム中の画面は 0.875rem（14px）以上、ほかは 0.75rem（12px）以上 */
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const MIN = 12;
/** ゲーム中の画面の文字 */
const MIN_PLAY = 14;
/** これより小さくてよいもの（ファイルと、その行に入っている字）と、そのわけ */
const ALLOWED: [file: string, text: string][] = [
  ["games/rowcards/style.css", ".rw-pips"], // 文字ではなく、失点の数の ●
  ["games/gunjin/style.css", "clamp("], // コマの名前。背の低い画面では、コマに入るように盤に合わせて小さくなる
];
/** 絵（SVG）の中の文字。px は絵の中の長さで、画面では絵の倍率をかけた大きさになる */
const SVG_TEXT = /fill:/;
/** styles.css の、この見出しから下がゲーム中の部品（人の札・自分の欄・降参など） */
const PLAY_PARTS = "ゲームの画面で共通に使う部品";

test("CSS の文字は、ゲーム中は14px以上、ほかは12px以上", () => {
  const src = new URL("../src/", import.meta.url);
  expect(readFileSync(new URL("styles.css", src), "utf8")).toContain(PLAY_PARTS);
  const small: string[] = [];
  for (const file of (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".css"))) {
    let min = /^games\/|ui\/kit\.css$/.test(file) ? MIN_PLAY : MIN;
    for (const line of readFileSync(new URL(file, src), "utf8").split("\n")) {
      if (file === "styles.css" && line.includes(PLAY_PARTS)) min = MIN_PLAY;
      if (SVG_TEXT.test(line) || ALLOWED.some(([f, text]) => f === file && line.includes(text))) continue;
      for (const [, value] of line.matchAll(/font-size:\s*([^;}]+)/g)) {
        for (const [, n, unit] of value.matchAll(/([\d.]+)(rem|px)/g)) {
          if (Number(n) * (unit === "rem" ? 16 : 1) < min) small.push(`${file}: ${line.trim()}`);
        }
      }
    }
  }
  expect(small).toEqual([]);
});

test("結果の画面（結果の欄・もう一度の一覧・スタンプ・点の表）の文字は、14px以上", () => {
  const src = new URL("../src/", import.meta.url);
  const small: string[] = [];
  for (const file of ["styles.css", "platform/ui/kit.css"]) {
    for (const line of readFileSync(new URL(file, src), "utf8").split("\n")) {
      if (!/\.(result|again|stamp|kit-table(?!-area)|ch-card)/.test(line)) continue;
      const size = /font-size:\s*([\d.]+)rem/.exec(line);
      if (size && Number(size[1]) * 16 < 14) small.push(`${file}: ${line.trim()}`);
    }
  }
  expect(small).toEqual([]);
});
