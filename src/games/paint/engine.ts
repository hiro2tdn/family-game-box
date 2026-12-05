import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { ApplyResult, GameResult } from "../../platform/types";

import { SEAT_NAMES } from "../../platform/kit/party";
export { SEAT_NAMES };

/** ぬれる色（6色）。席の色とは別 */
export const PAINTS = [
  { name: "あか", color: "#e8574a" },
  { name: "きいろ", color: "#f2c230" },
  { name: "きみどり", color: "#8cc63f" },
  { name: "みずいろ", color: "#46b4d8" },
  { name: "むらさき", color: "#9a6ad0" },
  { name: "ちゃいろ", color: "#a7744a" },
];

export type PaintSize = "small" | "medium" | "large";
export interface PaintOptions {
  size: PaintSize;
}
/** 盤の大きさ（どれも縦長） */
export const GRIDS: Record<PaintSize, { cols: number; rows: number }> = {
  small: { cols: 7, rows: 9 },
  medium: { cols: 9, rows: 12 },
  large: { cols: 11, rows: 15 },
};
export const SIZES = Object.keys(GRIDS) as PaintSize[];

/** 自分の陣地を、えらんだ色にぬる */
export type PaintAction = { type: "paint"; color: number };

export interface PaintState {
  cols: number;
  rows: number;
  players: number;
  names: string[];
  /** マスごとの色（PAINTS の番号） */
  colors: number[];
  /** マスごとの持ち主の席（だれのものでもなければ -1） */
  owner: number[];
  /** 席ごとの陣地の今の色 */
  cur: number[];
  /** 席ごとのスタートのマス */
  home: number[];
  turn: number;
  /** だれも陣地を広げられなかった番が続いた数（決まらないまま終わらなくなるのを防ぐ） */
  stall: number;
  last: { player: number; color: number; gained: number } | null;
  over: boolean;
}

/** 席ごとのスタートのすみ：左下・右上・左上・右下（2人なら向かい合わせ） */
function corners(cols: number, rows: number): number[] {
  return [(rows - 1) * cols, cols - 1, 0, rows * cols - 1];
}

export function neighbors(s: { cols: number; rows: number }, i: number): number[] {
  const r = Math.floor(i / s.cols);
  const c = i % s.cols;
  const list: number[] = [];
  if (r > 0) list.push(i - s.cols);
  if (r < s.rows - 1) list.push(i + s.cols);
  if (c > 0) list.push(i - 1);
  if (c < s.cols - 1) list.push(i + 1);
  return list;
}

/** 陣地に、となりあう同じ色（color）のだれのものでもないマスを広げる。広げたマスの数を返す（owner を書きかえる） */
function grow(s: { cols: number; rows: number }, colors: number[], owner: number[], player: number, color: number): number {
  const stack = owner.map((o, i) => (o === player ? i : -1)).filter((i) => i >= 0);
  let gained = 0;
  while (stack.length) {
    const i = stack.pop()!;
    for (const j of neighbors(s, i)) {
      if (owner[j] < 0 && colors[j] === color) {
        owner[j] = player;
        gained++;
        stack.push(j);
      }
    }
  }
  return gained;
}

export function createInitialState(options: PaintOptions, seed: number, players: number, names: string[]): PaintState {
  const { cols, rows } = GRIDS[SIZES.includes(options?.size) ? options.size : "medium"];
  const n = Math.max(2, Math.min(4, players));
  const rand = seededRandom(seed);
  const colors = Array.from({ length: cols * rows }, () => Math.floor(rand() * PAINTS.length));
  const home = corners(cols, rows).slice(0, n);
  // スタートのマスの色は、みんなちがう色にする
  home.forEach((h, k) => {
    while (home.slice(0, k).some((o) => colors[o] === colors[h])) colors[h] = (colors[h] + 1) % PAINTS.length;
  });
  const owner = Array(cols * rows).fill(-1);
  home.forEach((h, p) => (owner[h] = p));
  const g = { cols, rows };
  home.forEach((h, p) => grow(g, colors, owner, p, colors[h]));
  return {
    cols,
    rows,
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    colors,
    owner,
    cur: home.map((h) => colors[h]),
    home,
    turn: 0,
    stall: 0,
    last: null,
    over: false,
  };
}

/** その席がえらべる色（自分の今の色と、ほかの人の今の色はえらべない） */
export function choices(s: PaintState, _player: number): number[] {
  return PAINTS.map((_, c) => c).filter((c) => !s.cur.includes(c));
}

/** 色 color にぬったら、何マス広がるか */
export function gainOf(s: PaintState, player: number, color: number): number {
  const owner = [...s.owner];
  return grow(s, s.colors, owner, player, color);
}

export function scoresOf(s: PaintState): number[] {
  const n = Array(s.players).fill(0);
  for (const o of s.owner) if (o >= 0) n[o]++;
  return n;
}

/** 勝ち負けが決まったか：1位の人に、ほかのだれも（のこりのマスを全部取っても）追いつけない */
function decided(s: PaintState, owner: number[]): boolean {
  const scores = Array(s.players).fill(0);
  let free = 0;
  for (const o of owner) {
    if (o >= 0) scores[o]++;
    else free++;
  }
  const sorted = [...scores].sort((a, b) => b - a);
  return free === 0 || sorted[0] > sorted[1] + free;
}

export function applyAction(s: PaintState, action: PaintAction, player: number): ApplyResult<PaintState> {
  if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== s.turn) return { ok: false, reason: "まだあなたの番ではありません" };
  const color = action?.type === "paint" ? action.color : -1;
  if (!choices(s, player).includes(color)) return { ok: false, reason: "その色はえらべません" };
  const colors = s.colors.map((c, i) => (s.owner[i] === player ? color : c));
  const owner = [...s.owner];
  const gained = grow(s, colors, owner, player, color);
  const cur = [...s.cur];
  cur[player] = color;
  const stall = gained > 0 ? 0 : s.stall + 1;
  const over = decided(s, owner) || stall >= s.players * 3;
  return {
    ok: true,
    state: { ...s, colors, owner, cur, stall, over, turn: (player + 1) % s.players, last: { player, color, gained } },
  };
}

export const getTurn = (s: PaintState) => (s.over ? -1 : s.turn);

export function getResult(s: PaintState): GameResult | null {
  if (!s.over) return null;
  return rankResult(scoresOf(s), (i) => s.names[i] || SEAT_NAMES[i], "マス", `陣地のマスの数（全部で${s.colors.length}マス）`);
}
