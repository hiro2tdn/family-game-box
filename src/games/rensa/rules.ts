import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * 連鎖ドロップ：ドロップが1つずつ上から落ちてくる。同じ色が縦横に3つ以上つながると消える。
 * 消えたあと上のドロップが落ちて、また3つつながると「連鎖」。連鎖ほど点が大きい。
 * 盤のことはここで全部決める（画面は Play.tsx。どれも決定的）
 */
export const COLS = 7;
export const ROWS = 10;
export const COLORS = 4;
export const TIME = 120;
/** つながると消える数 */
export const POP_SIZE = 3;
/** 出てくる列（まん中） */
export const SPAWN_X = 3;
/** 盤：上の行から順に。-1 は空き、0〜3 は色 */
export type Grid = number[];
/** 落ちてくるドロップ1つ */
export interface Piece {
  x: number;
  y: number;
  color: number;
}

export const emptyGrid = (): Grid => Array(COLS * ROWS).fill(-1);
export const at = (g: Grid, x: number, y: number): number => (x < 0 || x >= COLS || y >= ROWS ? 9 : y < 0 ? -1 : g[y * COLS + x]);

/** 落ちてくる色の順番（シードで決まる。みんな同じ） */
export function colorsOf(seed: number, count = 600): number[] {
  const rand = seededRandom(seed);
  // 始めの4つは3色だけ（始めからそろえやすく）
  return Array.from({ length: count }, (_, i) => Math.floor(rand() * (i < 4 ? 3 : COLORS)));
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export const fits = (g: Grid, p: Piece): boolean => at(g, p.x, p.y) === -1;

export const spawn = (color: number): Piece => ({ x: SPAWN_X, y: 0, color });

/** 横に動かす（動けなければ null） */
export function shift(g: Grid, p: Piece, dx: number): Piece | null {
  const q = { ...p, x: p.x + dx };
  return fits(g, q) ? q : null;
}

/** 1つ下へ（動けなければ null） */
export const fall = (g: Grid, p: Piece): Piece | null => {
  const q = { ...p, y: p.y + 1 };
  return fits(g, q) ? q : null;
};

/** 一番下まで落としたところ */
export function dropped(g: Grid, p: Piece): Piece {
  let q = p;
  for (let n = fall(g, q); n; n = fall(g, q)) q = n;
  return q;
}

/** ドロップを盤におく */
export function lock(g: Grid, p: Piece): Grid {
  const out = g.slice();
  if (p.y >= 0) out[p.y * COLS + p.x] = p.color;
  return out;
}

/** 浮いているドロップを下へ落とす */
export function settle(g: Grid): Grid {
  const out = emptyGrid();
  for (let x = 0; x < COLS; x++) {
    let y2 = ROWS - 1;
    for (let y = ROWS - 1; y >= 0; y--) {
      const c = g[y * COLS + x];
      if (c >= 0) out[y2-- * COLS + x] = c;
    }
  }
  return out;
}

/** POP_SIZE 以上つながった同じ色のマス（つながりごと） */
export function groupsToPop(g: Grid): number[][] {
  const seen = new Set<number>();
  const groups: number[][] = [];
  for (let i = 0; i < g.length; i++) {
    if (g[i] < 0 || seen.has(i)) continue;
    const group: number[] = [];
    const stack = [i];
    seen.add(i);
    while (stack.length) {
      const j = stack.pop()!;
      group.push(j);
      const x = j % COLS;
      const y = Math.floor(j / COLS);
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        const k = ny * COLS + nx;
        if (!seen.has(k) && g[k] === g[i]) {
          seen.add(k);
          stack.push(k);
        }
      }
    }
    if (group.length >= POP_SIZE) groups.push(group);
  }
  return groups;
}

/** 連鎖の倍：1連鎖 ×1、2連鎖 ×2、3連鎖 ×3 … */
export const chainMult = (chain: number): number => Math.max(1, chain);
/** 1回消えたときの点：消えた数 × 10 × 連鎖の倍 */
export const popPoints = (count: number, chain: number): number => count * 10 * chainMult(chain);

/** 消えるマスを消して落とす */
export function clearCells(g: Grid, cells: number[]): Grid {
  const out = g.slice();
  for (const i of cells) out[i] = -1;
  return settle(out);
}

/** 連鎖を最後まで進める（画面では1つずつ見せる。時間切れのときはこれでまとめて数える） */
export function resolveAll(g: Grid, chain = 0): { grid: Grid; points: number; chain: number } {
  let grid = g;
  let points = 0;
  for (let groups = groupsToPop(grid); groups.length; groups = groupsToPop(grid)) {
    chain++;
    const cells = groups.flat();
    points += popPoints(cells.length, chain);
    grid = clearCells(grid, cells);
  }
  return { grid, points, chain };
}

/** 落ちる間かく（秒）。時間がたつと少しずつ速く */
export const fallInterval = (elapsed: number): number => Math.max(0.25, 0.6 - elapsed * 0.003);

export const rules = challengeRules({
  id: "rensa",
  name: "連鎖ドロップ",
  description: "1つずつ落ちてくるドロップを積んで、同じ色を3つつなげて消す。消えたあとまたそろう「連鎖」で大きな点に",
  category: "action",
  howToPlay: [
    "ドロップが1つずつ上から落ちてきます。◀ ▶ で動かし、「▼」で一気に落とします。",
    "同じ色が縦横に3つ以上つながると消えます（消えた数 × 10点）。消えたあと上のドロップが落ちて、またそろうと「連鎖」。2連鎖は2倍、3連鎖は3倍…と、連鎖ほど点が大きくなります。",
    `時間は${TIME}秒。まん中の列が一番上まで積み上がって次のドロップが出せなくなったら、そこでおしまい。落ちてくる色の順番はみんな同じです。`,
  ],
  rounds: 2,
  min: 0,
  max: 999999,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 30, 160) * 10,
});
