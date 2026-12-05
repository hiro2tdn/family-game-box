import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * かさねて陣取り：マスにこまをかさねていく。いちばん上のこまの人が、そのマスの持ち主。
 * 3だんになったマスはもうかさねられない。おわりに、持っているマスの高さの合計が多い人の勝ち
 */
export const SIZE = 5;
export const MAX_H = 3;
export const piecesFor = (players: number) => [0, 0, 11, 9, 7][players];

export interface StacksState extends PartyBase {
  /** マスごとのこま（下から順に席） */
  stacks: number[][];
  left: number[];
  turn: number;
  last: number;
}
export type StacksAction = { type: "put"; at: number };

export function pointsOf(s: { stacks: number[][]; players: number }): number[] {
  const pts = Array(s.players).fill(0);
  for (const st of s.stacks) if (st.length) pts[st[st.length - 1]] += st.length;
  return pts;
}
export const isOver = (s: StacksState) => s.left.every((x) => x === 0) || s.stacks.every((st) => st.length >= MAX_H);

export const rules = defineRules<StacksState, StacksAction, Record<string, never>>({
  id: "stacks",
  name: "かさねて陣取り",
  category: "board",
  description: "マスにこまをかさねて、いちばん上をとった人がそのマスの持ち主。高いマスほど点が大きい（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、こまを1つマスに置きます。空いているマスにも、だれかのこまの上にもかさねられます。",
    "いちばん上のこまの人が、そのマスの持ち主です。マスの点は高さ（1〜3）。",
    `${MAX_H}だんになったマスは、もうかさねられません（持ち主が決まります）。`,
    "こまを全部置いたらおわり。持っているマスの点の合計が多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, stacks: Array.from({ length: SIZE * SIZE }, () => []), left: Array(base.players).fill(piecesFor(base.players)), turn: 0, last: -1 };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "put" || !Number.isInteger(a.at) || !(a.at >= 0 && a.at < s.stacks.length) || s.stacks[a.at].length >= MAX_H) return { ok: false, reason: "そこには置けません" };
    const stacks = s.stacks.map((st, i) => (i === a.at ? [...st, player] : st));
    const left = s.left.map((x, i) => (i === player ? x - 1 : x));
    let turn = nextSeat(s, player);
    for (let k = 0; k < s.players && left[turn] === 0; k++) turn = nextSeat(s, turn);
    return { ok: true, state: { ...s, stacks, left, turn, last: a.at } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "点", "持っているマスの高さの合計") : null),
  // CPU：置いたあとの（自分の点 − いちばん多いほかの人の点）。2だんのマスに置かれると3だんでとられるので少しさける
  cpuAction: (s, p, seed) => {
    const opts = s.stacks.map((st, i) => (st.length < MAX_H ? i : -1)).filter((i) => i >= 0);
    const at = pickBest(opts, (i) => {
      const stacks = s.stacks.map((st, k) => (k === i ? [...st, p] : st));
      const pts = pointsOf({ stacks, players: s.players });
      const others = Math.max(...pts.filter((_x, k) => k !== p));
      const risk = stacks[i].length === MAX_H - 1 ? 2 : 0;
      return pts[p] - others - risk;
    }, seededRandom(seed));
    return { type: "put", at };
  },
});
