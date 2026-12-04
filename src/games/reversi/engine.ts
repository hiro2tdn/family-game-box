import type { PlayerId, Pos, ReversiAction, ReversiState, Stone } from "./types";

export const SIZE = 8;

/** 石の色の呼び名（席番号順）。席0＝黒（先に打つ）、席1＝白 */
export const COLOR_NAMES = ["くろ", "しろ"];

export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);
const inBoard = (r: number, c: number) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

const DIRS: [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

// ---- 初期状態 ----

/** 中央の4マスに、黒・白を斜めに2つずつ置く（左上と右下が白）。黒が先に打つ */
export function createInitialState(): ReversiState {
  const board: Stone[][] = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => null));
  const m = SIZE / 2;
  board[m - 1][m - 1] = 1;
  board[m][m] = 1;
  board[m - 1][m] = 0;
  board[m][m - 1] = 0;
  return { board, turn: 0, result: null, lastMove: null, passed: null };
}

// ---- 合法手 ----

/** player が pos に置いたときに裏返る石（置けないなら空） */
export function flipsFor(board: Stone[][], pos: Pos, player: PlayerId): Pos[] {
  const [r0, c0] = pos;
  if (!inBoard(r0, c0) || board[r0][c0] !== null) return [];
  const out: Pos[] = [];
  for (const [dr, dc] of DIRS) {
    const line: Pos[] = [];
    let r = r0 + dr;
    let c = c0 + dc;
    while (inBoard(r, c) && board[r][c] === other(player)) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }
    if (line.length > 0 && inBoard(r, c) && board[r][c] === player) out.push(...line);
  }
  return out;
}

/** player が置けるマスの一覧 */
export function legalMoves(board: Stone[][], player: PlayerId): Pos[] {
  const out: Pos[] = [];
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) if (flipsFor(board, [r, c], player).length > 0) out.push([r, c]);
  return out;
}

export function countStones(board: Stone[][]): [number, number] {
  const counts: [number, number] = [0, 0];
  for (const row of board) for (const s of row) if (s !== null) counts[s]++;
  return counts;
}

// ---- 指し手の適用 ----

export type ApplyResult = { ok: true; state: ReversiState } | { ok: false; reason: string };

const isPos = (p: unknown): p is Pos =>
  Array.isArray(p) &&
  p.length === 2 &&
  Number.isInteger(p[0]) &&
  Number.isInteger(p[1]) &&
  inBoard(p[0] as number, p[1] as number);

/**
 * 石を置いて挟んだ石を裏返す。
 * 次の人が置けなければ自動でパスし（手番はそのまま）、どちらも置けなければ終局。
 */
export function applyAction(state: ReversiState, action: ReversiAction, player: PlayerId): ApplyResult {
  if (state.result) return { ok: false, reason: "対局はすでに終了しています" };
  if (player !== state.turn) return { ok: false, reason: "相手の手番です" };
  if (!action || typeof action !== "object" || action.type !== "place") return { ok: false, reason: "不明な指し手です" };
  if (!isPos(action.to)) return { ok: false, reason: "盤の外です" };
  const [r, c] = action.to;
  if (state.board[r][c] !== null) return { ok: false, reason: "もう石があります" };
  const flipped = flipsFor(state.board, action.to, player);
  if (flipped.length === 0) return { ok: false, reason: "相手の石をはさめるところに置いてください" };

  const board = state.board.map((row) => [...row]);
  board[r][c] = player;
  for (const [fr, fc] of flipped) board[fr][fc] = player;

  const s: ReversiState = { board, turn: other(player), result: null, lastMove: { to: [r, c], flipped }, passed: null };
  if (legalMoves(board, s.turn).length === 0) {
    if (legalMoves(board, player).length > 0) {
      // 次の人は置けるところがないのでパス。もう一度同じ人の番
      s.passed = s.turn;
      s.turn = player;
    } else {
      const counts = countStones(board);
      s.result = { winner: counts[0] === counts[1] ? null : counts[0] > counts[1] ? 0 : 1, counts };
    }
  }
  return { ok: true, state: s };
}
