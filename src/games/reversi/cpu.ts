/**
 * リバーシの CPU。数手先まで読んで（αβ法）、角や辺を大事にする評価で手を選ぶ。
 * 同じくらいよい手が複数あるときは、シードの乱数で選ぶ（毎回同じ打ち方にならないように）。
 */
import { seededRandom } from "../../platform/random";
import { applyAction, countStones, legalMoves, SIZE } from "./engine";
import type { PlayerId, ReversiAction, ReversiState } from "./types";

/** 読む深さ（自分と相手の手を合わせた数） */
const DEPTH = 3;

/** マスごとの価値：角は高く、角のとなりは危ない */
const WEIGHTS = [
  [100, -20, 10, 5, 5, 10, -20, 100],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [100, -20, 10, 5, 5, 10, -20, 100],
];

function evaluate(s: ReversiState, me: PlayerId): number {
  if (s.result) {
    if (s.result.winner === null) return 0;
    return s.result.winner === me ? 100000 : -100000;
  }
  let score = 0;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const v = s.board[r][c];
      if (v === null) continue;
      score += v === me ? WEIGHTS[r][c] : -WEIGHTS[r][c];
    }
  // 置ける場所の多さ（多いほど有利）
  const foe: PlayerId = me === 0 ? 1 : 0;
  score += 5 * (legalMoves(s.board, me).length - legalMoves(s.board, foe).length);
  return score;
}

function search(s: ReversiState, depth: number, alpha: number, beta: number, me: PlayerId): number {
  if (depth === 0 || s.result) return evaluate(s, me);
  const moves = legalMoves(s.board, s.turn);
  const maximize = s.turn === me;
  let best = maximize ? -Infinity : Infinity;
  for (const to of moves) {
    const r = applyAction(s, { type: "place", to }, s.turn);
    if (!r.ok) continue;
    const v = search(r.state, depth - 1, alpha, beta, me);
    if (maximize) {
      best = Math.max(best, v);
      alpha = Math.max(alpha, v);
    } else {
      best = Math.min(best, v);
      beta = Math.min(beta, v);
    }
    if (beta <= alpha) break;
  }
  return best;
}

export function cpuAction(state: ReversiState, player: number, seed: number): ReversiAction {
  const me = player as PlayerId;
  const moves = legalMoves(state.board, me);
  const rand = seededRandom(seed);
  // 残りが少なくなったら、最後まで石の数で読み切る
  const empty = SIZE * SIZE - countStones(state.board).reduce((a, b) => a + b, 0);
  const depth = empty <= 8 ? empty : DEPTH;
  let best: { to: [number, number]; score: number }[] = [];
  for (const to of moves) {
    const r = applyAction(state, { type: "place", to }, me);
    if (!r.ok) continue;
    const score = search(r.state, depth - 1, -Infinity, Infinity, me);
    if (best.length === 0 || score > best[0].score) best = [{ to, score }];
    else if (score === best[0].score) best.push({ to, score });
  }
  const pick = best[Math.floor(rand() * best.length)] ?? { to: moves[0] };
  return { type: "place", to: pick.to };
}
