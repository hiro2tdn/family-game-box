import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { HIDDEN, hideSeed } from "../../platform/kit/hide";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 連鎖ドロップ：ドロップが1つずつ上から落ちてくる。同じ色が縦横に3つ以上つながると消える。
 * 消えたあと上のドロップが落ちて、また3つつながると「連鎖」。消した点 ÷ 30 個の「じゃまドロップ」が、ほかの人の盤に落ちる。
 * じゃまドロップは、となりで色のドロップが消えるといっしょに消える。まん中の列が一番上までうまった人からアウト。最後まで残った人の勝ち。
 * 落ちる動きはそれぞれの画面で見せるだけで、記録に残るのは「どの列に落としたか」だけ（どれも決定的）
 */
export const COLS = 7;
export const ROWS = 10;
export const COLORS = 4;
/** じゃまドロップの色 */
export const JUNK = 4;
/** 1回に落ちてくるじゃまドロップの一番多い数（1段分） */
export const JUNK_MAX = COLS;
/** この数を落としたあとは、落とすたびに自分にもじゃまドロップが1つ落ちる（いつか必ず終わるように） */
export const OVERTIME = 60;
/** だれも負けないまま、みんながこの数を落としたら終わり */
export const CAP = 200;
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

/** 状態に入れる、これから落ちてくる色の数（今のドロップと、見える次の3つ） */
export const NEXT = 4;
/** count 個落としたあとの、これから落ちてくる色（NEXT 個） */
const nextOf = (seed: number, count: number): number[] => {
  const colors = colorsOf(seed);
  return Array.from({ length: NEXT }, (_, k) => colors[(count + k) % colors.length]);
};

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
    if (g[i] < 0 || g[i] === JUNK || seen.has(i)) continue;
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

/** 消えるマスを消して落とす（となりのじゃまドロップもいっしょに消える） */
export function clearCells(g: Grid, cells: number[]): Grid {
  const out = g.slice();
  for (const i of cells) {
    out[i] = -1;
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && out[ny * COLS + nx] === JUNK) out[ny * COLS + nx] = -1;
    }
  }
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

/** 落ちる間かく（秒）。落とした数がふえると少しずつ速く */
export const fallInterval = (count: number): number => Math.max(0.25, 0.6 - count * 0.006);
/** 消した点から、ほかの人に送るじゃまドロップの数 */
export const junkOf = (points: number) => Math.floor(points / 30);

/** まん中の列（出てくるところ）から、横に動いて行ける列か */
export function reachable(g: Grid, x: number): boolean {
  if (!Number.isInteger(x) || x < 0 || x >= COLS || at(g, SPAWN_X, 0) !== -1) return false;
  for (let k = Math.min(x, SPAWN_X); k <= Math.max(x, SPAWN_X); k++) if (at(g, k, 0) !== -1) return false;
  return true;
}
/** じゃまドロップを n 個落とす（列はシードで決まる。うまった列には落ちない） */
export function addJunk(g: Grid, n: number, seed: number): Grid {
  const out = g.slice();
  const cols = shuffled(Array.from({ length: COLS }, (_, x) => x), seededRandom(seed));
  for (let k = 0; k < Math.min(n, JUNK_MAX); k++) {
    const x = cols[k];
    let y = -1;
    while (y + 1 < ROWS && out[(y + 1) * COLS + x] < 0) y++;
    if (y >= 0) out[y * COLS + x] = JUNK;
  }
  return out;
}
/** 列 x に落とした結果 */
export function dropAt(g: Grid, x: number, color: number) {
  const landed = settle(lock(g, dropped(g, { x, y: 0, color })));
  return { landed, ...resolveAll(landed) };
}

export interface RensaState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  grids: Grid[];
  /** 席ごとの、落とした数（次の色の番号） */
  count: number[];
  /** 席ごとの、これから落ちてくる色（今のドロップから NEXT 個。ほかの人の分は隠す：どれも -1） */
  next: number[][];
  /** 席ごとの、これから落ちてくるじゃまドロップ */
  pending: number[];
  /** アウトになった順（席の番号） */
  outs: number[];
  /** 席ごとの、直前の1手（画面で連鎖を見せる） */
  last: ({ n: number; chain: number; sent: number } | null)[];
}
export type RensaAction = { type: "drop"; x: number };

export const alive = (s: RensaState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => !s.outs.includes(p));
export const isOver = (s: RensaState) => alive(s).length <= 1 || s.count.every((n, p) => n >= CAP || s.outs.includes(p));

/** 残った順の点：先にアウトになった人から 1, 2, …。残った人は人数 ＋ 盤のあき（少しだけ） */
function placeOf(s: RensaState): number[] {
  return Array.from({ length: s.players }, (_, p) => {
    const k = s.outs.indexOf(p);
    return k >= 0 ? k + 1 : s.players + s.grids[p].filter((c) => c < 0).length / 100;
  });
}

export const rules = defineRules<RensaState, RensaAction, Record<string, never>>({
  id: "rensa",
  name: "連鎖ドロップ",
  description: "同じ色を3つつなげて消すと、ほかの人の盤にじゃまドロップが落ちる。最後まで残った人の勝ち",
  category: "action",
  howToPlay: [
    "ドロップが1つずつ上から落ちてきます。◀ ▶ で動かし、「▼」で一気に落とします。みんなそれぞれの盤で同時に遊びます。",
    "同じ色が縦横に3つ以上つながると消えます。消えたあと上のドロップが落ちて、またそろうと「連鎖」。連鎖ほどたくさん、ほかの人の盤に灰色の「じゃまドロップ」が落ちます。",
    "じゃまドロップは、となりで色のドロップが消えるといっしょに消えます。自分にじゃまドロップが来ていても、先に消せば打ち消せます。",
    `まん中の列が一番上までうまったらアウト。最後まで残った人の勝ち。${OVERTIME}個落としたあとは、自分にも少しずつじゃまドロップが落ちてきます。落ちてくる色の順番はみんな同じです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const n = base.players;
    return { ...base, seed, grids: Array.from({ length: n }, emptyGrid), count: Array(n).fill(0), next: Array.from({ length: n }, () => nextOf(seed, 0)), pending: Array(n).fill(0), outs: [], last: Array(n).fill(null) };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.outs.includes(player) || s.count[player] >= CAP) return { ok: false, reason: "もう落とせません" };
    if (a?.type !== "drop" || !reachable(s.grids[player], a.x)) return { ok: false, reason: "そこへは落とせません" };
    const n = s.count[player];
    const color = s.next[player][0];
    const r = dropAt(s.grids[player], a.x, color);
    // 送る数は、まず自分に来ているじゃまドロップを打ち消す
    let send = junkOf(r.points);
    const pending = s.pending.slice();
    const cancel = Math.min(send, pending[player]);
    pending[player] -= cancel;
    send -= cancel;
    if (send > 0) for (const p of alive(s)) if (p !== player) pending[p] += send;
    let grid = r.grid;
    // 消えなかったときだけ、来ているじゃまドロップが落ちてくる
    if (r.chain === 0) {
      const fallN = Math.min(JUNK_MAX, pending[player] + (n + 1 > OVERTIME ? 1 : 0));
      if (fallN > 0) {
        grid = addJunk(grid, fallN, mixSeed(s.seed, 5000 + player * 1000 + n));
        pending[player] = Math.max(0, pending[player] - fallN);
      }
    }
    const grids = s.grids.map((g, p) => (p === player ? grid : g));
    const outs = at(grid, SPAWN_X, 0) !== -1 ? [...s.outs, player] : s.outs;
    return {
      ok: true,
      state: {
        ...s,
        grids,
        count: s.count.map((c, p) => (p === player ? c + 1 : c)),
        next: s.next.map((q, p) => (p === player ? nextOf(s.seed, n + 1) : q)),
        pending: pending.map((v, p) => (outs.includes(p) ? 0 : v)),
        outs,
        last: s.last.map((l, p) => (p === player ? { n, chain: r.chain, sent: junkOf(r.points) } : l)),
      },
    };
  },
  view: (s, seat) => ({ ...hideSeed(s), next: s.next.map((q, p) => (p === seat ? q : q.map(() => HIDDEN))) }),
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : alive(s).filter((p) => s.count[p] < CAP)),
  getResult: (s) =>
    isOver(s) ? rankResult(placeOf(s), (i) => labelOf(s.names, i), "", "残った順", false, (v) => (v > s.players - 1 ? "最後まで残った" : `${v}番目にアウト`)) : null,
  // CPU（テスト用）：一番多く消せる列。消せなければ低い列
  cpuAction: (s, player, seed) => {
    const g = s.grids[player];
    const color = s.next[player][0];
    const rand = seededRandom(seed);
    let best = { x: SPAWN_X, v: -Infinity };
    for (let x = 0; x < COLS; x++) {
      if (!reachable(g, x)) continue;
      const r = dropAt(g, x, color);
      const v = r.points * 10 + dropped(g, { x, y: 0, color }).y + rand();
      if (v > best.v) best = { x, v };
    }
    return { type: "drop", x: best.x };
  },
});

