import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { dieRoll } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * チンチロリン：親（順番に交代）と子が、サイコロ3個で役の強さを比べる。
 * 役が出るまで3回まで振れる。親が強い役（シゴロ・ゾロ目・ピンゾロ）なら親の総取り、ヒフミ・目なしなら親の総負け。
 * それ以外は、子がひとりずつ振って親と比べる。勝った役で点の動きが変わる。親が2周したら終わり
 */
export const TRIES = 3;
export const LAPS = 2;
export const START = 20;

export type Hand =
  | { kind: "pinzoro" }
  | { kind: "zoro"; n: number }
  | { kind: "shigoro" }
  | { kind: "me"; n: number }
  | { kind: "none" }
  | { kind: "hifumi" };

/** サイコロ3個の役（目なしなら none） */
export function handOf(dice: readonly number[]): Hand {
  const d = [...dice].sort((a, b) => a - b);
  if (d[0] === d[2]) return d[0] === 1 ? { kind: "pinzoro" } : { kind: "zoro", n: d[0] };
  if (d.join() === "4,5,6") return { kind: "shigoro" };
  if (d.join() === "1,2,3") return { kind: "hifumi" };
  if (d[0] === d[1]) return { kind: "me", n: d[2] };
  if (d[1] === d[2]) return { kind: "me", n: d[0] };
  return { kind: "none" };
}
/** 強さ（大きいほど強い） */
export function strengthOf(h: Hand): number {
  switch (h.kind) {
    case "pinzoro":
      return 100;
    case "zoro":
      return 80 + h.n;
    case "shigoro":
      return 70;
    case "me":
      return h.n;
    case "none":
      return 0;
    case "hifumi":
      return -1;
  }
}
/** 勝ったときにもらう点（ヒフミで負けた人は2倍払う） */
export function payOf(h: Hand): number {
  return h.kind === "pinzoro" ? 5 : h.kind === "zoro" ? 3 : h.kind === "shigoro" ? 2 : 1;
}
export function nameOf(h: Hand): string {
  switch (h.kind) {
    case "pinzoro":
      return "ピンゾロ";
    case "zoro":
      return `${h.n}のゾロ目`;
    case "shigoro":
      return "シゴロ";
    case "me":
      return `${h.n}の目`;
    case "none":
      return "目なし";
    case "hifumi":
      return "ヒフミ";
  }
}

export interface ChinState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 何回目の親か（0 から。players × LAPS 回） */
  round: number;
  dealer: number;
  turn: number;
  /** 今の人が振った回数 */
  tries: number;
  /** 振った回数の合計（次の目は dieRoll(seed, rolls * 3 + k)） */
  rolls: number;
  dice: number[];
  /** この回に決まった役（まだなら null） */
  hands: (Hand | null)[];
  points: number[];
  over: boolean;
  /** 最後に終わった回の点の動き */
  settled: { round: number; dealer: number; hands: (Hand | null)[]; delta: number[] } | null;
  last: { seat: number; dice: number[]; hand: Hand; final: boolean } | null;
}
export type ChinAction = { type: "roll" };

const isOver = (s: ChinState) => s.over;

/** 点の動き：親と各子を比べる（子が null なら比べない＝親の総取り・総負けのときは全員） */
function settle(s: ChinState, hands: (Hand | null)[]): number[] {
  const delta = Array(s.players).fill(0);
  const d = hands[s.dealer] as Hand;
  for (let p = 0; p < s.players; p++) {
    if (p === s.dealer) continue;
    const c = hands[p];
    // 子が振っていないのは、親の総取り・総負け（親の役だけで決まる）
    const dealerWins = c ? strengthOf(d) > strengthOf(c) : strengthOf(d) >= 70;
    const tie = c ? strengthOf(d) === strengthOf(c) : false;
    if (tie) continue;
    const winner = dealerWins ? d : (c ?? { kind: "me", n: 0 });
    const loser = dealerWins ? c : d;
    const amount = payOf(winner) * (loser?.kind === "hifumi" ? 2 : 1);
    delta[p] += dealerWins ? -amount : amount;
    delta[s.dealer] += dealerWins ? amount : -amount;
  }
  return delta;
}

function nextRound(s: ChinState, hands: (Hand | null)[]): ChinState {
  const delta = settle(s, hands);
  const points = s.points.map((x, i) => x + delta[i]);
  const round = s.round + 1;
  const settled = { round: s.round, dealer: s.dealer, hands, delta };
  if (round >= s.players * LAPS) return { ...s, points, round, settled, over: true, hands, tries: 0 };
  const dealer = nextSeat(s, s.dealer);
  return { ...s, points, round, dealer, turn: dealer, tries: 0, hands: Array(s.players).fill(null), settled };
}

export const rules = defineRules<ChinState, ChinAction, Record<string, never>>({
  id: "chinchiro",
  name: "チンチロリン",
  category: "classic",
  description: "親と子がサイコロ3個の役で勝負。親は順番に交代。点の一番多い人の勝ち",
  howToPlay: [
    "サイコロを3個振ります。役が出るまで3回まで振れます。",
    "役の強さ：ピンゾロ（1・1・1）＞ ゾロ目（同じ目3つ。6が強い）＞ シゴロ（4・5・6）＞ 目（2つが同じで、残りの1つが目。6の目が一番強い）＞ 目なし ＞ ヒフミ（1・2・3）。",
    "親が先に振ります。シゴロ以上なら親の総取り、ヒフミか目なしなら親の総負け。それ以外なら子がひとりずつ振って、親と比べます。",
    "勝った人は、勝った役に合わせて点をもらいます（目 1点、シゴロ 2点、ゾロ目 3点、ピンゾロ 5点。負けた方がヒフミなら2倍）。同じ強さなら点は動きません。",
    `持ち点は${START}点から。親が全員に${LAPS}回ずつ回ったら終わり。点の一番多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return {
      ...base,
      seed,
      round: 0,
      dealer: 0,
      turn: 0,
      tries: 0,
      rolls: 0,
      dice: [],
      hands: Array(base.players).fill(null),
      points: Array(base.players).fill(START),
      over: false,
      settled: null,
      last: null,
    };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "roll") return { ok: false, reason: "サイコロを振ってね" };
    const dice = [0, 1, 2].map((k) => dieRoll(s.seed, s.rolls * 3 + k));
    const hand = handOf(dice);
    const tries = s.tries + 1;
    const base = { ...s, dice, rolls: s.rolls + 1 };
    if (hand.kind === "none" && tries < TRIES) return { ok: true, state: { ...base, tries, last: { seat: player, dice, hand, final: false } } };
    const last = { seat: player, dice, hand, final: true };
    const hands = s.hands.map((h, i) => (i === player ? hand : h));
    if (player === s.dealer) {
      const st = strengthOf(hand);
      // 親の役で決まる（総取り・総負け）
      if (st >= 70 || st <= 0) return { ok: true, state: { ...nextRound(base, hands), last } };
    }
    const next = nextSeat(s, player);
    if (next === s.dealer) return { ok: true, state: { ...nextRound(base, hands), last } };
    return { ok: true, state: { ...base, hands, turn: next, tries: 0, last } };
  }),
  view: hideSeed,
  getResult: (s) => (s.over ? rankResult(s.points, (i) => labelOf(s.names, i), "点", "持ち点") : null),
  cpuAction: () => ({ type: "roll" }),
});
