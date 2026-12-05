/**
 * 2人で対戦するゲーム（席は2つ）の共通の決まり。rules.ts で `...duoRules()` を書くと、人数・CPU・呼び名の設定がそろう。
 * 人が足りない分は CPU が入る。どちらの席になるか（先にうごくか）は、ゲームのはじめにランダムで決まる。
 * 入力した名前を呼び名に、その人がえらんだ色を席の色（--seat0・--seat1）に使う
 */
import { shuffled } from "../random";
import { SEAT_NAMES } from "./party";

export interface DuoBase {
  players: 2;
  names: string[];
}

export const duoBase = (names: readonly string[]): DuoBase => ({ players: 2, names: [names[0] ?? "", names[1] ?? ""] });

export function duoRules() {
  return {
    category: "duo" as const,
    minPlayers: 1,
    maxPlayers: 2,
    seats: 2,
    usesNames: true,
    playerNames: SEAT_NAMES.slice(0, 2),
  };
}

/** 共通の遊び方の最後の1行 */
export const DUO_HOWTO = "人が足りない分は CPU が入ります。どちらが先かは、ゲームのはじめにランダムで決まります。";

/** 相手の席 */
export const other = (seat: number) => 1 - seat;

/**
 * CPU の読み（ミニマックス＋アルファベータ）。depth 手先まで読み、evaluate（me から見た点。大きいほど me に有利）がいちばん高くなる手をえらぶ。
 * 手番が続くゲーム（チェッカーの連続とびなど）でも、turn で番を見るので使える。同じ点の手は rand で決める（決定的）
 */
export function searchBest<S, A>(
  s: S,
  me: number,
  o: {
    moves: (s: S) => A[];
    play: (s: S, a: A) => S;
    /** 番の席（終わっていたら -1） */
    turn: (s: S) => number;
    evaluate: (s: S, me: number) => number;
    depth: number;
    rand: () => number;
  },
): A {
  const root = shuffled(o.moves(s), o.rand);
  const value = (st: S, d: number, alpha: number, beta: number): number => {
    const t = o.turn(st);
    if (d === 0 || t < 0) return o.evaluate(st, me);
    const ms = o.moves(st);
    if (ms.length === 0) return o.evaluate(st, me);
    if (t === me) {
      let best = -Infinity;
      for (const m of ms) {
        best = Math.max(best, value(o.play(st, m), d - 1, alpha, beta));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const m of ms) {
      best = Math.min(best, value(o.play(st, m), d - 1, alpha, beta));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  };
  let bestMove = root[0];
  let bestScore = -Infinity;
  for (const m of root) {
    const v = value(o.play(s, m), o.depth - 1, bestScore, Infinity);
    if (v > bestScore) {
      bestScore = v;
      bestMove = m;
    }
  }
  return bestMove;
}
