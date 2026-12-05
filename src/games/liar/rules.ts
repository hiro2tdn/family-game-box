import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { diceRoll, mixSeed, seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * うそつきサイコロ：みんな自分のサイコロをふって、自分の目だけ見る。順番に「ぜんぶのサイコロの中に、◯の目が△こ以上ある」と言っていく（前の人より大きく）。
 * 「うそだ！」と言われたら、ぜんぶのサイコロを見せて数える。あっていれば言った人の勝ちで、言われた人のサイコロが1つへる。
 * サイコロがなくなったらおしまい。最後までのこった人の勝ち
 */
export const DICE = 4;
export interface Bid {
  count: number;
  face: number;
}
export interface LiarState extends PartyBase {
  seed: number;
  round: number;
  dice: number[][];
  bid: Bid | null;
  bidder: number;
  turn: number;
  /** 前の「うそだ！」の結果 */
  reveal: { dice: number[][]; bid: Bid; caller: number; bidder: number; actual: number; loser: number } | null;
}
export type LiarAction = { type: "bid"; count: number; face: number } | { type: "call" };

export const total = (s: LiarState) => s.dice.reduce((a, d) => a + d.length, 0);
export const alive = (s: LiarState) => s.dice.map((d, i) => (d.length ? i : -1)).filter((i) => i >= 0);
export const isOver = (s: LiarState) => alive(s).length <= 1;
export const higher = (a: Bid, b: Bid | null) => !b || a.count > b.count || (a.count === b.count && a.face > b.face);
const rollAll = (seed: number, round: number, counts: number[]) => counts.map((n, i) => (n ? diceRoll(mixSeed(seed, round * 10 + i), n) : []));
function nextAlive(s: LiarState, from: number) {
  let t = from;
  for (let k = 0; k < s.players; k++) {
    t = nextSeat(s, t);
    if (s.dice[t].length) return t;
  }
  return from;
}

export const rules = defineRules<LiarState, LiarAction, Record<string, never>>({
  id: "liar",
  name: "うそつきサイコロ",
  category: "dice",
  description: "自分のサイコロだけ見て、「◯の目がぜんぶで△こ以上ある」と言い合う。うそだと思ったら「うそだ！」（2〜4人。足りない席は CPU）",
  howToPlay: [
    `みんなサイコロを${DICE}こずつふり、自分の目だけ見ます。`,
    "自分の番には、みんなのサイコロぜんぶの中に「◯の目が△こ以上ある」と言います。前の人より、こ数を多くするか、同じこ数で大きい目にします。",
    "前の人の言ったことがうそだと思ったら「うそだ！」。ぜんぶのサイコロを見て数え、本当なら「うそだ！」と言った人が、うそなら言った人が、サイコロを1つへらします。",
    "サイコロがなくなったらおしまい。最後までのこった人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, round: 0, dice: rollAll(seed, 0, Array(base.players).fill(DICE)), bid: null, bidder: -1, turn: 0, reveal: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "bid") {
      const b = { count: a.count, face: a.face };
      if (!Number.isInteger(b.count) || !Number.isInteger(b.face) || b.face < 1 || b.face > 6 || b.count < 1 || b.count > total(s) || !higher(b, s.bid)) return { ok: false, reason: "前より大きく言ってね" };
      return { ok: true, state: { ...s, bid: b, bidder: player, turn: nextAlive(s, player) } };
    }
    if (a?.type === "call") {
      if (!s.bid) return { ok: false, reason: "まだだれも言っていません" };
      const actual = s.dice.flat().filter((d) => d === s.bid!.face).length;
      const loser = actual >= s.bid.count ? player : s.bidder;
      const counts = s.dice.map((d, i) => (i === loser ? d.length - 1 : d.length));
      const round = s.round + 1;
      const next: LiarState = { ...s, round, dice: rollAll(s.seed, round, counts), bid: null, bidder: -1, reveal: { dice: s.dice, bid: s.bid, caller: player, bidder: s.bidder, actual, loser } };
      // 次の回は、負けた人から（いなくなったらその次）
      return { ok: true, state: { ...next, turn: counts[loser] ? loser : nextAlive(next, loser) } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? { winner: alive(s)[0], reason: `${labelOf(s.names, alive(s)[0])}のサイコロが最後までのこった` } : null),
  // CPU：自分の目と、ほかの人のサイコロの 1/6 から、ありそうなこ数を考える
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const mine = s.dice[p];
    const others = total(s) - mine.length;
    const expect = (face: number) => mine.filter((d) => d === face).length + others / 6;
    if (s.bid && s.bid.count > expect(s.bid.face) + 0.8 + rand() * 0.6) return { type: "call" };
    // 自分が多く持っている目で、前より大きく
    const faces = [1, 2, 3, 4, 5, 6].sort((a, b) => expect(b) - expect(a) || b - a);
    for (const face of faces) {
      const count = Math.max(1, s.bid ? (face > s.bid.face ? s.bid.count : s.bid.count + 1) : Math.max(1, Math.floor(expect(face))));
      if (count <= Math.round(expect(face) + 0.5) && count <= total(s)) return { type: "bid", count, face };
    }
    if (s.bid) return { type: "call" };
    return { type: "bid", count: 1, face: faces[0] };
  },
});
