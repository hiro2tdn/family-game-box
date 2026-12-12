/**
 * 2人で対戦するゲーム（席は2つ）の共通の決まり。rules.ts で `...duoRules()` を書くと、人数・CPU・呼び名の設定がそろう。
 * 1人で遊ぶときは CPU と対戦する。どちらの席になるか（先に動くか）は、ゲームの最初にランダムで決まる。
 * 入力した名前を呼び名に、その人が選んだ色を席の色（--seat0・--seat1）に使う
 */
import { seededRandom, shuffled } from "../random";
import type { CpuLevel } from "../types";
import { pick } from "./cpu";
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
export const DUO_HOWTO = "1人で遊ぶときは CPU と対戦します（強さは3段階から選べます）。どちらが先かは、ゲームの最初にランダムで決まります。";

/** 相手の席 */
export const other = (seat: number) => 1 - seat;

/**
 * CPU の読み（ミニマックス＋アルファベータ）。depth 手先まで読み、evaluate（me から見た点。大きいほど me に有利）が一番高くなる手を選ぶ。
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

/** 弱い CPU が、よく考えずに適当な手を選ぶ割合（強さの順：弱い・普通・強い） */
const SLIP_RATE = [0.35, 0, 0] as const;

/** その強さの CPU が、今回はよく考えずに適当な手を選ぶか（rand を1回使う） */
export const slips = (level: CpuLevel, rand: () => number): boolean => rand() < SLIP_RATE[level];

/**
 * 強さに合わせた CPU の手（searchBest を使うゲーム用）。depth は強さごとの読む深さ [弱い, 普通, 強い]。
 * 弱いときは、ときどき適当な手を選ぶ（slips）
 */
export function levelSearch<S, A>(
  s: S,
  me: number,
  level: CpuLevel,
  seed: number,
  o: {
    moves: (s: S) => A[];
    play: (s: S, a: A) => S;
    turn: (s: S) => number;
    evaluate: (s: S, me: number) => number;
    depth: readonly [number, number, number];
  },
): A {
  const rand = seededRandom(seed);
  if (slips(level, rand)) return pick(o.moves(s), rand);
  return searchBest(s, me, { ...o, depth: o.depth[level] ?? o.depth[1], rand });
}
