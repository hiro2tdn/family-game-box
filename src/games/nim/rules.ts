import { pick } from "../../platform/kit/cpu";
import { DUO_HOWTO, duoBase, duoRules, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * ニム：4つの山から、順番にどれか1つの山を選んで好きな数（1個以上）だけ取る。最後の1個を取った人の勝ち。
 * 山の数は毎回ちがう（シード）。先の人と後の人のどちらが有利な並びかも半分ずつになるようにする
 */
export const PILES = 4;
export const MAX = 7;
export interface NimState extends DuoBase {
  piles: number[];
  turn: number;
  winner: number | null;
  last: { seat: number; pile: number; take: number } | null;
}
export type NimAction = { type: "take"; pile: number; n: number };

export const isOver = (s: NimState) => s.winner !== null;
export const nimSum = (piles: readonly number[]) => piles.reduce((a, b) => a ^ b, 0);

/** 必勝の手（なければ null）：取ったあと、山の数の XOR が 0 になる取り方 */
export function bestMove(piles: readonly number[]): NimAction | null {
  const x = nimSum(piles);
  if (!x) return null;
  for (let pile = 0; pile < piles.length; pile++) {
    const to = piles[pile] ^ x;
    if (to < piles[pile]) return { type: "take", pile, n: piles[pile] - to };
  }
  return null;
}

export const movesOf = (piles: readonly number[]): NimAction[] =>
  piles.flatMap((n, pile) => Array.from({ length: n }, (_, k) => ({ type: "take" as const, pile, n: k + 1 })));

/** 強い CPU がまちがえない割合（弱い・普通・強い） */
const SURE = [0.25, 0.6, 1];

export const rules = defineRules<NimState, NimAction, Record<string, never>>({
  id: "nim",
  name: "ニム",
  ...duoRules(),
  category: "classic",
  description: "4つの山から、順番に1つの山を選んで好きな数だけ取る。最後の1個を取った人の勝ち",
  howToPlay: [
    `山が${PILES}つあります（それぞれ1〜${MAX}個）。`,
    "自分の番に、どれか1つの山を選んで、1個以上、好きな数だけ取ります（取りたいところのおかしをタップすると、上からそこまで取ります）。",
    "最後の1個を取った人の勝ちです。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const rand = seededRandom(seed);
    // 半分の回は先の人に、半分の回は後の人に必勝の並び（XOR が 0 なら後の人の必勝）
    const zero = rand() < 0.5;
    const deal = () => Array.from({ length: PILES }, () => 1 + Math.floor(rand() * MAX));
    let piles = deal();
    while ((nimSum(piles) === 0) !== zero) piles = deal();
    return { ...duoBase(names), piles, turn: 0, winner: null, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "take" || !Number.isInteger(a.pile) || !Number.isInteger(a.n)) return { ok: false, reason: "その操作はできません" };
    if (a.n < 1 || !(s.piles[a.pile] >= a.n)) return { ok: false, reason: "その数は取れません" };
    const piles = s.piles.map((p, i) => (i === a.pile ? p - a.n : p));
    const done = piles.every((p) => p === 0);
    return { ok: true, state: { ...s, piles, turn: 1 - player, winner: done ? player : null, last: { seat: player, pile: a.pile, take: a.n } } };
  }),
  getResult: (s) => (s.winner === null ? null : { winner: s.winner, reason: `${labelOf(s.names, s.winner)}が最後の1個を取りました` }),
  // CPU：強さに合わせた割合で必勝の手。それ以外（必勝の手がないときも）は、少しだけ取る
  cpuAction: (s, _p, seed, level = 1) => {
    const rand = seededRandom(seed);
    const best = bestMove(s.piles);
    if (best && rand() < SURE[level]) return best;
    const small = movesOf(s.piles).filter((m) => m.n <= 2);
    return pick(small.length ? small : movesOf(s.piles), rand);
  },
});
