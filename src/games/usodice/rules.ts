import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { dieRoll, mixSeed, seededRandom } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";
import { HIDDEN, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * ライアーズダイス：みんな自分のサイコロをふる（自分の目は自分にしか見えない）。
 * 順番に「全員の中に 4 が 3個以上ある」のように、前の人より大きく宣言していく。
 * 1 の目は、ほかのどの目としても数える（1 の宣言のときは 1 だけ）。
 * 信じられなければ「うそ！」。はずれた人のサイコロが1個へる。最後までサイコロが残った人の勝ち
 */
export const START_DICE = 5;

export interface Bid {
  count: number;
  face: number;
}
export interface UsoState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 何回目の勝負か（目を決めるのに使う） */
  round: number;
  /** 席ごとのサイコロの数 */
  counts: number[];
  /** 今の勝負の目（席ごと） */
  dice: number[][];
  turn: number;
  /** 今の宣言（まだなければ null） */
  bid: (Bid & { seat: number }) | null;
  /** サイコロがなくなった順 */
  outOrder: number[];
  /** 前の「うそ！」の結果（みんなの目を見せる） */
  last: { caller: number; bidder: number; bid: Bid; actual: number; loser: number; dice: number[][] } | null;
}
export type UsoAction = { type: "bid"; count: number; face: number } | { type: "call" };

function rollAll(seed: number, round: number, counts: number[]): number[][] {
  return counts.map((n, p) => Array.from({ length: n }, (_, i) => dieRoll(mixSeed(seed, round * 8 + p), i)));
}
export const totalDice = (s: UsoState) => s.counts.reduce((a, b) => a + b, 0);
export const alive = (s: UsoState) => s.counts.map((n, p) => (n > 0 ? p : -1)).filter((p) => p >= 0);
/** 次にサイコロを持っている人 */
export function nextAlive(s: { players: number; counts: number[] }, seat: number): number {
  let p = nextSeat(s, seat);
  while (s.counts[p] === 0) p = nextSeat(s, p);
  return p;
}
/**
 * a が b より大きい宣言か。2〜6 どうしは、数が多いか、同じ数で目が大きい。
 * 1 は2倍の重み：1 の宣言にかえるときは前の数の半分（切り上げ）以上、1 から2〜6 にもどすときは前の数の2倍＋1 以上。
 * 勝負の最初の宣言は 1 にできない
 */
export function higher(a: Bid, b: Bid | null): boolean {
  if (!b) return a.face !== 1;
  if (a.face === 1 && b.face === 1) return a.count > b.count;
  if (a.face === 1) return a.count >= Math.ceil(b.count / 2);
  if (b.face === 1) return a.count >= b.count * 2 + 1;
  return a.count > b.count || (a.count === b.count && a.face > b.face);
}
/** face の目で宣言するとき、前の宣言 b より大きくなる一番小さい数 */
export function minCount(face: number, b: Bid | null): number {
  let n = 1;
  while (!higher({ count: n, face }, b) && n < 1000) n++;
  return n;
}
/** 宣言の目が全員のサイコロにいくつあるか（1 はどの目にも数える） */
export const countFace = (dice: readonly number[], face: number) => dice.filter((v) => v === face || (face !== 1 && v === 1)).length;
export const isOver = (s: UsoState) => alive(s).length <= 1;

export const rules = defineRules<UsoState, UsoAction, Record<string, never>>({
  id: "usodice",
  name: "ライアーズダイス",
  category: "world",
  description: "自分の目は自分にしか見えない。全員のサイコロに何がいくつあるか、うそもまぜて宣言しあう。最後までサイコロが残った人の勝ち",
  howToPlay: [
    `みんなサイコロを${START_DICE}個ずつ持っています。勝負のたびに全員ふります。自分の目だけが見えます。`,
    "順番に「全員の中に 4 が 3個以上ある」のように宣言します。前の人より数を多くするか、同じ数で目を大きくします。",
    "1 の目は、ほかのどの目としても数えます（4 の宣言なら、4 と 1 を数える）。1 そのものの宣言は2倍の重み：1 にかえるときは前の数の半分（切り上げ）以上、1 から ほかの目にもどすときは2倍＋1 以上。勝負の最初の宣言は 1 にできません。",
    "前の宣言が信じられなければ「うそ！」。全員の目を見せて数えます。",
    "本当に宣言の数以上あれば「うそ！」と言った人の、足りなければ宣言した人のサイコロが1個へります。へった人から次の勝負です。",
    "サイコロがなくなった人はおしまい。最後までサイコロが残った人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const counts = Array.from({ length: base.players }, () => START_DICE);
    return { ...base, seed, round: 0, counts, dice: rollAll(seed, 0, counts), turn: base.players - 1, bid: null, outOrder: [], last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type === "bid") {
      const bid = { count: a.count, face: a.face };
      if (!Number.isInteger(bid.count) || !Number.isInteger(bid.face) || bid.face < 1 || bid.face > 6 || bid.count < 1 || bid.count > totalDice(s)) {
        return { ok: false, reason: "数と目を選んでね" };
      }
      if (!higher(bid, s.bid)) return { ok: false, reason: "前の宣言より大きくしてね" };
      return { ok: true, state: { ...s, bid: { ...bid, seat: player }, turn: nextAlive(s, player) } };
    }
    if (a?.type === "call") {
      if (!s.bid) return { ok: false, reason: "まだ宣言がありません" };
      const actual = countFace(s.dice.flat(), s.bid.face);
      const loser = actual >= s.bid.count ? player : s.bid.seat;
      const counts = s.counts.map((n, p) => (p === loser ? n - 1 : n));
      const outOrder = counts[loser] === 0 ? [...s.outOrder, loser] : s.outOrder;
      const round = s.round + 1;
      const next = { ...s, counts };
      const turn = counts[loser] > 0 ? loser : nextAlive(next, loser);
      return {
        ok: true,
        state: {
          ...next,
          round,
          outOrder,
          dice: rollAll(s.seed, round, counts),
          turn,
          bid: null,
          last: { caller: player, bidder: s.bid.seat, bid: { count: s.bid.count, face: s.bid.face }, actual, loser, dice: s.dice },
        },
      };
    }
    return { ok: false, reason: "その操作はできません" };
  }),
  // ほかの人のサイコロは隠す（勝負のあとの last.dice は、みんなに見せる）
  view: (s, seat) => ({ ...hideSeed(s), dice: hideHands(s.dice, seat, HIDDEN) }),
  getResult: (s): GameResult | null => {
    if (!isOver(s)) return null;
    const win = alive(s)[0];
    const order = [win, ...[...s.outOrder].reverse()];
    return { winner: win, reason: "最後までサイコロが残りました", details: order.map((p, i) => `${i + 1}位　${labelOf(s.names, p)}`) };
  },
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const mine = s.dice[p];
    const others = totalDice(s) - mine.length;
    /** その目がいくつあると見こめるか（1 はどの目にも数える） */
    const expect = (face: number) => countFace(mine, face) + (others * (face === 1 ? 1 : 2)) / 6;
    if (s.bid && s.bid.count > expect(s.bid.face) + 0.6 + rand() * 0.8) return { type: "call" };
    // 自分の多い目で、前より大きい一番小さい宣言（ときどき1つ多めに）
    const faces = [1, 2, 3, 4, 5, 6].filter((f) => s.bid || f !== 1).sort((a, b) => expect(b) - expect(a) || b - a);
    for (const face of faces) {
      let count = s.bid ? minCount(face, s.bid) : Math.max(1, Math.floor(expect(face)));
      if (rand() < 0.2) count++;
      if (count <= totalDice(s) && count <= expect(face) + 1.2) return { type: "bid", count, face };
    }
    if (s.bid) return { type: "call" };
    return { type: "bid", count: 1, face: faces[0] };
  },
});
