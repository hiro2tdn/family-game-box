/**
 * いぬねこ将棋の CPU。数手先まで読んで（αβ法）、駒の数と王の安全で手を選ぶ。
 * 同じくらいよい手が複数あるときは、シードの乱数で選ぶ（毎回同じ指し方にならないように）。
 */
import { seededRandom } from "../../platform/random";
import { applyAction, COLS, goalRow, legalActions, pieceDef, ROWS } from "./engine";
import type { InunekoAction, InunekoState, PlayerId } from "./types";

/** 読む深さ（自分と相手の手を合わせた数） */
const DEPTH = 4;
const WIN = 100000;

/** 駒の価値（盤の上。持ち駒は少し低め） */
const VALUE: Record<string, number> = { king: 0, diagonal: 30, straight: 50, pup: 10, grown: 40 };
const valueOf = (piece: string) => VALUE[piece] ?? pieceDef(piece).moves.length * 8;

function evaluate(s: InunekoState, me: PlayerId): number {
  let score = 0;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = s.board[r][c];
      if (!cell) continue;
      let v = valueOf(cell.piece);
      // 王が前に出ているほど、トライに近い
      if (pieceDef(cell.piece).isKing) v += 4 * (ROWS - 1 - Math.abs(goalRow(cell.owner) - r));
      score += cell.owner === me ? v : -v;
    }
  for (const p of [0, 1] as PlayerId[])
    for (const piece of s.hands[p]) score += (p === me ? 1 : -1) * (valueOf(piece) * 0.8);
  return score;
}

function search(s: InunekoState, depth: number, alpha: number, beta: number, me: PlayerId): number {
  if (s.result) {
    if (s.result.winner === null) return 0;
    // 早く勝つ・遅く負けるほうを選ぶ
    return s.result.winner === me ? WIN + depth : -WIN - depth;
  }
  if (depth === 0) return evaluate(s, me);
  const maximize = s.turn === me;
  let best = maximize ? -Infinity : Infinity;
  for (const a of legalActions(s)) {
    const r = applyAction(s, a, s.turn);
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

export function cpuAction(state: InunekoState, player: number, seed: number): InunekoAction {
  const me = player as PlayerId;
  const actions = legalActions(state);
  const rand = seededRandom(seed);
  let best: { a: InunekoAction; score: number }[] = [];
  for (const a of actions) {
    const r = applyAction(state, a, me);
    if (!r.ok) continue;
    const score = search(r.state, DEPTH - 1, -Infinity, Infinity, me);
    if (best.length === 0 || score > best[0].score) best = [{ a, score }];
    else if (score === best[0].score) best.push({ a, score });
  }
  return (best[Math.floor(rand() * best.length)] ?? { a: actions[0] }).a;
}
