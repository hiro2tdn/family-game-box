import { pickBest } from "../../platform/kit/cpu";
import { neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * 隣取り：数字のマスを順番に1つずつ取る。取れるのは、前の人が取ったマスの隣（縦・横）だけ。
 * 最初はスタート（0点のマス）の隣から。隣が全部取られていたら、どこでも取れる。取った数字の合計が多い人の勝ち
 */
export const G = { cols: 6, rows: 7 };
/** 後の番の人ほど、最初に持っている点（人数ごと、番の順に。先に取る人が有利にならないように） */
export const HEAD_START: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 3], 4: [0, 2, 4, 4] };

export interface NeighborsState extends PartyBase {
  values: number[];
  owner: number[];
  turn: number;
  last: number;
  scores: number[];
}
export type NeighborsAction = { type: "take"; at: number };

export function choicesOf(s: NeighborsState): number[] {
  const free = (i: number) => s.owner[i] < 0;
  const near = s.last >= 0 ? neighborsOf(G, s.last).filter(free) : [];
  return near.length ? near : s.owner.map((_o, i) => i).filter(free);
}
export const isOver = (s: NeighborsState) => s.owner.every((o) => o >= 0);

export const rules = defineRules<NeighborsState, NeighborsAction, Record<string, never>>({
  id: "neighbors",
  name: "隣取り",
  category: "territory",
  description: "数字のマスを順番に取る。取れるのは前の人が取ったマスの隣だけ。大きい数を取りつつ、次の人にはあげない",
  howToPlay: [
    "マスには 1〜9 の数字が書いてあります。自分の番にマスを1つ取り、その数字が自分の点になります。",
    "取れるのは、前の人が取ったマスの隣（縦・横）だけ。隣が全部取られていたら、どこでも取れます。最初の人は、0のマス（スタート）の隣から取ります。",
    "次の人に大きい数を取らせないように取るのがコツ。全部取られたらおわりで、合計が多い人の勝ちです。",
    "先に取る人が有利にならないように、後の番の人ほど少し点を持って始まります。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const values = Array.from({ length: G.cols * G.rows }, () => 1 + Math.floor(rand() * rand() * 9));
    // スタートのマス（0点）。最初の人もその隣からしか取れない（先の人が一番大きい数を取れないように）
    const start = Math.floor(rand() * values.length);
    values[start] = 0;
    return { ...base, values, owner: Array(G.cols * G.rows).fill(-1), turn: 0, last: start, scores: [...HEAD_START[base.players]] };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "take" || !choicesOf(s).includes(a.at)) return { ok: false, reason: "そこは取れません" };
    return {
      ok: true,
      state: { ...s, owner: s.owner.map((o, i) => (i === a.at ? player : o)), last: a.at, turn: nextSeat(s, player), scores: s.scores.map((x, i) => (i === player ? x + s.values[a.at] : x)) },
    };
  }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "取った数字の合計") : null),
  // CPU：取る数字 − 次の人が取れる一番大きい数字
  cpuAction: (s, p, seed) => {
    const at = pickBest(choicesOf(s), (i) => {
      const next = { ...s, owner: s.owner.map((o, k) => (k === i ? p : o)), last: i };
      const best = Math.max(0, ...choicesOf(next).map((k) => s.values[k]));
      return s.values[i] - best * 0.8;
    }, seededRandom(seed));
    return { type: "take", at };
  },
});
