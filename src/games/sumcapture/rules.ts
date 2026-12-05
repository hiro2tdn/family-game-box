import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * たしざん取り：手札を1枚出し、場のカードの「同じ数」か「たして同じ数になる組」を取る。
 * 場を空にしたら「そうじ」でボーナス。取ったカードの数（＋ボーナス）が多い人の勝ち
 */
export const RANKS = 10;
export const HAND = 3;
export const SWEEP = 3;
export const card = (id: number) => cardOf(id, RANKS);
export const rankOf = (id: number) => card(id).rank;

export interface SumState extends PartyBase {
  pile: number[];
  hands: number[][];
  table: number[];
  taken: number[];
  sweeps: number[];
  turn: number;
  /** 最後に取った人（おわりに場にのこったカードをもらう） */
  lastTaker: number;
  over: boolean;
  last: { seat: number; id: number; took: number[]; sweep: boolean } | null;
}
export type SumAction = { type: "play"; id: number; take: number[] };

/** 場から、合計が n になる組（ぜんぶ） */
export function captures(table: number[], n: number): number[][] {
  const out: number[][] = [];
  const walk = (i: number, left: number, cur: number[]) => {
    if (left === 0 && cur.length) out.push(cur);
    if (left <= 0) return;
    for (let k = i; k < table.length; k++) if (rankOf(table[k]) <= left) walk(k + 1, left - rankOf(table[k]), [...cur, table[k]]);
  };
  walk(0, n, []);
  return out;
}

const sum = (ids: number[]) => ids.reduce((a, id) => a + rankOf(id), 0);
export const pointsOf = (s: SumState) => s.taken.map((t, i) => t + s.sweeps[i] * SWEEP);

export const rules = defineRules<SumState, SumAction, Record<string, never>>({
  id: "sumcapture",
  name: "たしざん取り",
  category: "cards",
  description: "手札を1枚出して、場の同じ数か、たして同じ数になるカードをまとめて取る。たくさん取った人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS}。場に4枚ならべ、1人${HAND}枚ずつ配ります。`,
    "自分の番に手札を1枚出します。場に同じ数があれば取れます。場のカードを何枚かたして同じ数になるときも、まとめて取れます（例：7 で 3 と 4）。",
    "取れないとき（取らないとき）は、出したカードを場に置きます。",
    `取って場が空になったら「そうじ」で、ボーナス${SWEEP}点。`,
    "手札がなくなったら、また配ります。山もなくなったらおわり（場にのこったカードは最後に取った人のもの）。取ったカードの数＋ボーナスが多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const pile = shuffledIds(RANKS * 4, seededRandom(seed));
    const table = pile.splice(-4, 4);
    const hands = Array.from({ length: base.players }, () => pile.splice(-HAND, HAND));
    return { ...base, pile, hands, table, taken: Array(base.players).fill(0), sweeps: Array(base.players).fill(0), turn: 0, lastTaker: -1, over: false, last: null };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "play" || !s.hands[player].includes(a.id) || !Array.isArray(a.take)) return { ok: false, reason: "その操作はできません" };
    const take = a.take;
    if (new Set(take).size !== take.length || !take.every((id) => s.table.includes(id))) return { ok: false, reason: "場のカードをえらんでね" };
    if (take.length && sum(take) !== rankOf(a.id)) return { ok: false, reason: "たして同じ数になるようにえらんでね" };
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => x !== a.id) : [...h]));
    let table = take.length ? s.table.filter((x) => !take.includes(x)) : [...s.table, a.id];
    const sweep = take.length > 0 && table.length === 0;
    let taken = s.taken.map((t, i) => (i === player && take.length ? t + take.length + 1 : t));
    const sweeps = s.sweeps.map((t, i) => (i === player && sweep ? t + 1 : t));
    const lastTaker = take.length ? player : s.lastTaker;
    const pile = [...s.pile];
    let over = false;
    // みんなの手札がなくなったら配る。山もなければおわり
    if (hands.every((h) => h.length === 0)) {
      if (pile.length) for (let p = 0; p < s.players; p++) hands[p] = pile.splice(-HAND, HAND);
      else {
        over = true;
        if (lastTaker >= 0) taken = taken.map((t, i) => (i === lastTaker ? t + table.length : t));
        table = [];
      }
    }
    let turn = nextSeat(s, player);
    for (let k = 0; k < s.players && !over && hands[turn].length === 0; k++) turn = nextSeat(s, turn);
    return { ok: true, state: { ...s, pile, hands, table, taken, sweeps, lastTaker, over, turn, last: { seat: player, id: a.id, took: take, sweep } } };
  },
  getTurn: (s) => (s.over ? -1 : s.turn),
  getResult: (s) => (s.over ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "点", `取ったカード＋そうじ（${SWEEP}点）`) : null),
  // CPU：いちばんたくさん取れる手。取れなければ、いちばん小さいカードを置く
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const moves: SumAction[] = [];
    for (const id of s.hands[p]) for (const c of captures(s.table, rankOf(id))) moves.push({ type: "play", id, take: c });
    if (moves.length) return pickBest(moves, (m) => m.take.length + (m.take.length === s.table.length ? SWEEP + 1 : 0), rand);
    return { type: "play", id: pickBest(s.hands[p], (id) => -rankOf(id), rand), take: [] };
  },
});
