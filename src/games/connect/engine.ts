import type { ApplyResult, GameResult } from "../../platform/types";

/** 盤：横7列×縦8段（縦長）。コマは下から積もる */
export const COLS = 7;
export const ROWS = 8;
/** 何個ならべたら勝ちか */
export const LINE = 4;

import { SEAT_NAMES } from "../../platform/kit/party";
export { SEAT_NAMES };

/** 列を選んで、コマを落とす */
export type ConnectAction = { type: "drop"; col: number };

export interface ConnectState {
  players: number;
  names: string[];
  /** cells[行][列]。行0が一番上。コマを置いた席（なければ -1） */
  cells: number[][];
  turn: number;
  /** 直前に置いたマス */
  last: { r: number; c: number; player: number } | null;
  /** 勝った席と、並んだマス（引き分けなら winner -1） */
  end: { winner: number; line: [number, number][] } | null;
}

export type ConnectOptions = Record<string, never>;

export function createInitialState(players: number, names: string[]): ConnectState {
  const n = Math.max(2, Math.min(4, players));
  return {
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    cells: Array.from({ length: ROWS }, () => Array(COLS).fill(-1)),
    turn: 0,
    last: null,
    end: null,
  };
}

/** その列に落としたとき、コマが止まる行（いっぱいなら -1） */
export function dropRow(cells: number[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (cells[r][col] < 0) return r;
  return -1;
}

/** 一番最初の1個は、真ん中の列に落とせない（真ん中から始められる先の人が有利になりすぎないように） */
export const CENTER = (COLS - 1) / 2;
export const firstOk = (s: { cells: number[][] }, col: number) => col !== CENTER || s.cells.some((row) => row.some((p) => p >= 0));

export function openCols(cells: number[][]): number[] {
  return Array.from({ length: COLS }, (_, c) => c).filter((c) => cells[0][c] < 0);
}

const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** (r, c) を通って、同じ席のコマが LINE 個以上ならんでいれば、そのマス */
export function lineThrough(cells: number[][], r: number, c: number): [number, number][] | null {
  const p = cells[r][c];
  if (p < 0) return null;
  for (const [dr, dc] of DIRS) {
    const line: [number, number][] = [[r, c]];
    for (const s of [1, -1]) {
      let y = r + dr * s;
      let x = c + dc * s;
      while (y >= 0 && y < ROWS && x >= 0 && x < COLS && cells[y][x] === p) {
        line.push([y, x]);
        y += dr * s;
        x += dc * s;
      }
    }
    if (line.length >= LINE) return line;
  }
  return null;
}

export function applyAction(state: ConnectState, action: ConnectAction, player: number): ApplyResult<ConnectState> {
  if (state.end) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== state.turn) return { ok: false, reason: "まだあなたの番ではありません" };
  const col = action?.type === "drop" ? action.col : -1;
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return { ok: false, reason: "そこには落とせません" };
  if (!firstOk(state, col)) return { ok: false, reason: "最初の1個は、真ん中の列には落とせません" };
  const r = dropRow(state.cells, col);
  if (r < 0) return { ok: false, reason: "その列はいっぱいです" };
  const cells = state.cells.map((row) => [...row]);
  cells[r][col] = player;
  const line = lineThrough(cells, r, col);
  const full = openCols(cells).length === 0;
  const end = line ? { winner: player, line } : full ? { winner: -1, line: [] } : null;
  return {
    ok: true,
    state: { ...state, cells, turn: end ? state.turn : (player + 1) % state.players, last: { r, c: col, player }, end },
  };
}

export const getTurn = (s: ConnectState) => (s.end ? -1 : s.turn);

/** 席ごとの置いたコマの数 */
export function countsOf(s: ConnectState): number[] {
  const n = Array(s.players).fill(0);
  for (const row of s.cells) for (const p of row) if (p >= 0) n[p]++;
  return n;
}

export function getResult(s: ConnectState): GameResult | null {
  if (!s.end) return null;
  if (s.end.winner < 0) return { winner: null, reason: "盤がいっぱいになりました" };
  return { winner: s.end.winner, reason: `${LINE}つならびました` };
}
