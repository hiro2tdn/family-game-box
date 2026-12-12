import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * 連鎖ドロップ：2つ組のドロップが上から落ちてくる。同じ色が縦横に4つ以上つながると消える。
 * 消えたあと上のドロップが落ちて、また4つつながると「連鎖」。連鎖ほど点が大きい。
 * 盤のことはここで全部決める（画面は Play.tsx。どれも決定的）
 */
export const COLS = 6;
export const ROWS = 12;
export const COLORS = 4;
export const TIME = 120;
/** 出てくる列（左から3番め） */
export const SPAWN_X = 2;
/** 盤：上の行から順に。-1 は空き、0〜3 は色 */
export type Grid = number[];
/** 落ちてくる2つ組。(x, y) が軸のドロップ、rot は子の向き（0 上・1 右・2 下・3 左） */
export interface Piece {
  x: number;
  y: number;
  rot: number;
  colors: [number, number];
}

export const emptyGrid = (): Grid => Array(COLS * ROWS).fill(-1);
export const at = (g: Grid, x: number, y: number): number => (x < 0 || x >= COLS || y >= ROWS ? 9 : y < 0 ? -1 : g[y * COLS + x]);

/** 落ちてくる組の順番（シードで決まる。みんな同じ） */
export function pairsOf(seed: number, count = 400): [number, number][] {
  const rand = seededRandom(seed);
  // 始めの2組は3色だけ（最初から手づまりにしない）
  return Array.from({ length: count }, (_, i) => {
    const n = i < 2 ? 3 : COLORS;
    return [Math.floor(rand() * n), Math.floor(rand() * n)];
  });
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/** 組の2つのマス：[軸, 子] */
export function cellsOf(p: Piece): [number, number][] {
  return [
    [p.x, p.y],
    [p.x + DX[p.rot], p.y + DY[p.rot]],
  ];
}

export const fits = (g: Grid, p: Piece): boolean => cellsOf(p).every(([x, y]) => at(g, x, y) === -1);

export const spawn = (colors: [number, number]): Piece => ({ x: SPAWN_X, y: 0, rot: 0, colors });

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

/** 右回り。かべやドロップに当たるときは、軸を反対へ1つずらして回す。それもだめなら上下入れかえ */
export function rotate(g: Grid, p: Piece): Piece | null {
  const rot = (p.rot + 1) % 4;
  for (const [dx, dy] of [
    [0, 0],
    [-DX[rot], -DY[rot]],
  ]) {
    const q = { ...p, rot, x: p.x + dx, y: p.y + dy };
    if (fits(g, q)) return q;
  }
  const flip = { ...p, rot: (p.rot + 2) % 4, y: p.rot === 0 ? p.y - 1 : p.rot === 2 ? p.y + 1 : p.y };
  return (p.rot === 0 || p.rot === 2) && fits(g, flip) ? flip : null;
}

/** 一番下まで落としたところ */
export function dropped(g: Grid, p: Piece): Piece {
  let q = p;
  for (let n = fall(g, q); n; n = fall(g, q)) q = n;
  return q;
}

/** 組を盤におく（盤の外の上にはみ出た分は消える） */
export function lock(g: Grid, p: Piece): Grid {
  const out = g.slice();
  cellsOf(p).forEach(([x, y], k) => {
    if (y >= 0) out[y * COLS + x] = p.colors[k];
  });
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

/** 4つ以上つながった同じ色のマス（つながりごと） */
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
    if (group.length >= 4) groups.push(group);
  }
  return groups;
}

/** 連鎖の倍：1連鎖 ×1、2連鎖 ×4、3連鎖 ×8、4連鎖 ×16 … */
export const chainMult = (chain: number): number => (chain <= 1 ? 1 : 2 ** chain);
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
export const fallInterval = (elapsed: number): number => Math.max(0.35, 0.8 - elapsed * 0.004);

export const rules = challengeRules({
  id: "rensa",
  name: "連鎖ドロップ",
  description: "落ちてくる2つ組のドロップを積んで、同じ色を4つつなげて消す。消えたあとまた4つそろう「連鎖」で大きな点に",
  category: "action",
  howToPlay: [
    "2つ組のドロップが上から落ちてきます。◀ ▶ で動かし、「回す」で向きを変え、「▼」で一気に落とします。",
    "同じ色が縦横に4つ以上つながると消えます（消えた数 × 10点）。消えたあと上のドロップが落ちて、また4つそろうと「連鎖」。2連鎖は4倍、3連鎖は8倍、4連鎖は16倍…と、連鎖ほど点が大きくなります。",
    `時間は${TIME}秒。一番上まで積み上がって次の組が出せなくなったら、そこでおしまい。落ちてくる色の順番はみんな同じです。`,
  ],
  rounds: 2,
  min: 0,
  max: 999999,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 30, 160) * 10,
});
