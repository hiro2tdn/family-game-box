import { pickBest } from "../../platform/kit/cpu";
import { neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * となりとり：数字のマスを順番に1つずつ取る。取れるのは、前の人が取ったマスのとなり（たて・よこ）だけ。
 * となりがぜんぶ取られていたら、どこでも取れる。取った数字の合計が多い人の勝ち
 */
export const G = { cols: 6, rows: 7 };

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
  name: "となりとり",
  category: "board",
  description: "数字のマスを順番に取る。取れるのは前の人が取ったマスのとなりだけ。大きい数を取りつつ、次の人にはあげない（2〜4人。足りない席は CPU）",
  howToPlay: [
    "マスには 1〜9 の数字が書いてあります。自分の番にマスを1つ取り、その数字が自分の点になります。",
    "取れるのは、前の人が取ったマスのとなり（たて・よこ）だけ。となりがぜんぶ取られていたら、どこでも取れます。",
    "次の人に大きい数を取らせないように取るのがコツ。全部取られたらおわりで、合計が多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const values = Array.from({ length: G.cols * G.rows }, () => 1 + Math.floor(rand() * rand() * 9));
    return { ...base, values, owner: Array(G.cols * G.rows).fill(-1), turn: 0, last: -1, scores: Array(base.players).fill(0) };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "take" || !choicesOf(s).includes(a.at)) return { ok: false, reason: "そこは取れません" };
    return {
      ok: true,
      state: { ...s, owner: s.owner.map((o, i) => (i === a.at ? player : o)), last: a.at, turn: nextSeat(s, player), scores: s.scores.map((x, i) => (i === player ? x + s.values[a.at] : x)) },
    };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "取った数字の合計") : null),
  // CPU：取る数字 − 次の人が取れるいちばん大きい数字
  cpuAction: (s, p, seed) => {
    const at = pickBest(choicesOf(s), (i) => {
      const next = { ...s, owner: s.owner.map((o, k) => (k === i ? p : o)), last: i };
      const best = Math.max(0, ...choicesOf(next).map((k) => s.values[k]));
      return s.values[i] - best * 0.8;
    }, seededRandom(seed));
    return { type: "take", at };
  },
});
