import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideSeed } from "../../platform/kit/hide";

/**
 * ポーカー（2〜4人・定番）：5枚の手札で役を作る。チップを賭けて、強い役（またははったり）で場のチップを取る。
 * 1回の流れ：参加料1枚 → 配る → 1回目の賭け → いらないカードを同時に交換 → 2回目の賭け → 見せ合い。
 * 賭けは「チェック／ベット（2枚）／コール／レイズ（+2枚）／降りる」。1回の賭けでレイズは2回まで。
 * 賭けられる合計は、まだ降りていない人の中で一番チップの少ない人が払える分まで（だれも払いきれなくならない）。
 * HANDS 回やるか、チップのある人が1人になったら終わり。チップの多い人の勝ち
 */
export const RANKS = 13;
export const HANDS = 6;
export const START = 20;
export const ANTE = 1;
export const BET = 2;
export const MAX_RAISES = 2;
export const card = (id: number) => cardOf(id, RANKS);
/** 強さ（2〜14。1 は 14） */
export const high = (id: number) => (card(id).rank === 1 ? 14 : card(id).rank);

export const HAND_NAMES = ["ハイカード", "ワンペア", "ツーペア", "スリーカード", "ストレート", "フラッシュ", "フルハウス", "フォーカード", "ストレートフラッシュ"];

/** 役の強さ（大きいほど強い）：[役, 比べる数…] */
export function scoreOf(ids: readonly number[]): number[] {
  const vals = ids.map(high).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  vals.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = ids.every((id) => card(id).suit === card(ids[0]).suit);
  const uniq = [...new Set(vals)];
  let straightTop = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightTop = uniq[0];
    else if (uniq.join() === "14,5,4,3,2") straightTop = 5;
  }
  const order = groups.map(([v]) => v);
  if (straightTop && flush) return [8, straightTop];
  if (groups[0][1] === 4) return [7, ...order];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, ...order];
  if (flush) return [5, ...vals];
  if (straightTop) return [4, straightTop];
  if (groups[0][1] === 3) return [3, ...order];
  if (groups[0][1] === 2 && groups[1][1] === 2) return [2, ...order];
  if (groups[0][1] === 2) return [1, ...order];
  return [0, ...vals];
}
export const compareScore = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
};

export type Phase = "bet1" | "swap" | "bet2" | "show";
export interface PokerState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  hand: number;
  deck: number[];
  hands: number[][];
  chips: number[];
  /** この回に出ている（チップがあって参加した）人 */
  inHand: boolean[];
  folded: boolean[];
  /** この賭けで出したチップ */
  bets: number[];
  pot: number;
  phase: Phase;
  turn: number;
  /** この賭けで、最後のレイズのあとに番が来た人 */
  acted: boolean[];
  raises: number;
  /** 交換した枚数（まだなら null） */
  swapped: (number | null)[];
  /** 見せ合いの結果 */
  winners: number[];
  ready: boolean[];
  /** 前の操作（画面のひとこと） */
  last: { seat: number; what: "check" | "bet" | "call" | "raise" | "fold" | "swap"; n: number } | null;
  over: boolean;
}
export type PokerAction =
  | { type: "check" }
  | { type: "bet" }
  | { type: "call" }
  | { type: "raise" }
  | { type: "fold" }
  | { type: "swap"; cards: number[] }
  | { type: "next" };

const live = (s: PokerState) => s.inHand.map((v, i) => v && !s.folded[i]);
const liveSeats = (s: PokerState) => live(s).flatMap((v, i) => (v ? [i] : []));
export const toCall = (s: PokerState, seat: number) => Math.max(...s.bets) - s.bets[seat];
/** この回にまだ賭け足せる上限（降りていない人の中で一番少ない、持ちチップ＋出したチップ） */
const capOf = (s: PokerState) => Math.min(...liveSeats(s).map((i) => s.chips[i] + s.bets[i]));
export const canBet = (s: PokerState, seat: number) => Math.max(...s.bets) === 0 && s.bets[seat] + BET <= capOf(s);
export const canRaise = (s: PokerState, seat: number) => Math.max(...s.bets) > 0 && s.raises < MAX_RAISES && Math.max(...s.bets) + BET <= capOf(s) && toCall(s, seat) + BET <= s.chips[seat];

function nextLive(s: PokerState, from: number): number {
  for (let k = 1; k <= s.players; k++) {
    const i = (from + k) % s.players;
    if (live(s)[i]) return i;
  }
  return from;
}

/** 新しい回を配る（チップのない人は出ない） */
function startHand(s: PokerState, hand: number): PokerState {
  const inHand = s.chips.map((c) => c >= ANTE);
  if (hand >= HANDS || inHand.filter(Boolean).length < 2) return { ...s, hand, over: true, phase: "show", turn: -1 };
  const deck = shuffledIds(52, seededRandom(mixSeed(s.seed, hand)));
  const hands = inHand.map((v) => (v ? deck.splice(deck.length - 5, 5) : []));
  const chips = s.chips.map((c, i) => (inHand[i] ? c - ANTE : c));
  const pot = inHand.filter(Boolean).length * ANTE;
  const base: PokerState = {
    ...s,
    hand,
    deck,
    hands,
    chips,
    inHand,
    folded: inHand.map(() => false),
    bets: inHand.map(() => 0),
    pot,
    phase: "bet1",
    turn: -1,
    acted: inHand.map(() => false),
    raises: 0,
    swapped: inHand.map(() => null),
    winners: [],
    ready: inHand.map(() => false),
    last: null,
  };
  // 最初に賭けるのは、回ごとに1つずつずれる
  return { ...base, turn: nextLive(base, (hand + s.players - 1) % s.players) };
}

/** 賭けが終わったら次へ */
function afterBet(s: PokerState): PokerState {
  const seats = liveSeats(s);
  if (seats.length === 1) return showdown(s);
  const top = Math.max(...s.bets);
  const done = seats.every((i) => s.acted[i] && s.bets[i] === top);
  if (!done) return { ...s, turn: nextLive(s, s.turn) };
  const pot = s.pot + s.bets.reduce((a, b) => a + b, 0);
  const cleared = { ...s, pot, bets: s.bets.map(() => 0), acted: s.acted.map(() => false), raises: 0 };
  if (s.phase === "bet1") return { ...cleared, phase: "swap", turn: -1 };
  return showdown(cleared);
}

function showdown(s: PokerState): PokerState {
  const pot = s.pot + s.bets.reduce((a, b) => a + b, 0);
  const seats = liveSeats(s);
  let winners = seats;
  if (seats.length > 1) {
    const best = seats.reduce((b, i) => (compareScore(scoreOf(s.hands[i]), scoreOf(s.hands[b])) > 0 ? i : b), seats[0]);
    winners = seats.filter((i) => compareScore(scoreOf(s.hands[i]), scoreOf(s.hands[best])) === 0);
  }
  const share = Math.floor(pot / winners.length);
  // 割り切れない分は、最初の勝った人へ
  const chips = s.chips.map((c, i) => c + (winners.includes(i) ? share : 0) + (i === winners[0] ? pot - share * winners.length : 0));
  return { ...s, chips, pot: 0, bets: s.bets.map(() => 0), winners, phase: "show", turn: -1, ready: s.inHand.map(() => false) };
}

export const actorsOf = (s: PokerState): number[] => {
  if (s.over) return [];
  if (s.phase === "show") return Array.from({ length: s.players }, (_, i) => i).filter((i) => !s.ready[i]);
  if (s.phase === "swap") return liveSeats(s).filter((i) => s.swapped[i] === null);
  return s.turn >= 0 ? [s.turn] : [];
};

export const rules = defineRules<PokerState, PokerAction, Record<string, never>>({
  id: "poker",
  name: "ポーカー",
  category: "classic",
  description: "5枚の手札で役を作り、チップを賭けて勝負。弱い手でも、相手を降ろせば勝てる",
  howToPlay: [
    `チップ${START}枚ずつで始めます。毎回、参加料${ANTE}枚を出してカードを5枚もらいます。`,
    `順番に賭けます：「チェック」（賭けずに回す）、「ベット」（${BET}枚賭ける）、「コール」（同じだけ出す）、「レイズ」（さらに${BET}枚上乗せ）、「降りる」。`,
    "1回目の賭けのあと、いらないカードをみんな同時に交換します（0〜5枚）。そのあと2回目の賭け。",
    "最後まで降りなかった人どうしで手札を見せ合い、一番強い役の人が場のチップを全部もらいます。ほかの人がみんな降りたら、残った人がもらえます。",
    "役（弱い順）：ハイカード、ワンペア、ツーペア、スリーカード、ストレート、フラッシュ、フルハウス、フォーカード、ストレートフラッシュ。1 が一番強い数です。",
    `${HANDS}回やるか、チップのある人が1人になったら終わり。チップの多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const n = base.players;
    const s0 = {
      ...base,
      seed,
      hand: 0,
      deck: [],
      hands: [],
      chips: Array(n).fill(START),
      inHand: [],
      folded: [],
      bets: [],
      pot: 0,
      phase: "bet1",
      turn: -1,
      acted: [],
      raises: 0,
      swapped: [],
      winners: [],
      ready: [],
      last: null,
      over: false,
    } as PokerState;
    return startHand(s0, 0);
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    if (s.phase === "show") {
      if (a?.type !== "next") return { ok: false, reason: "その操作はできません" };
      const ready = s.ready.map((r, i) => r || i === player);
      if (ready.every(Boolean)) return { ok: true, state: startHand({ ...s, ready }, s.hand + 1) };
      return { ok: true, state: { ...s, ready } };
    }
    if (s.phase === "swap") {
      if (a?.type !== "swap" || !Array.isArray(a.cards) || a.cards.length > 5 || new Set(a.cards).size !== a.cards.length || !a.cards.every((c) => s.hands[player].includes(c)))
        return { ok: false, reason: "交換するカードを選んでね" };
      const deck = [...s.deck];
      const hands = s.hands.map((h, i) => (i === player ? [...h.filter((c) => !a.cards.includes(c)), ...deck.splice(deck.length - a.cards.length, a.cards.length)] : h));
      const swapped = s.swapped.map((v, i) => (i === player ? a.cards.length : v));
      const next = { ...s, deck, hands, swapped, last: { seat: player, what: "swap" as const, n: a.cards.length } };
      if (liveSeats(next).every((i) => swapped[i] !== null)) return { ok: true, state: { ...next, phase: "bet2", turn: nextLive(next, (s.hand + s.players - 1) % s.players) } };
      return { ok: true, state: next };
    }
    // 賭け
    const top = Math.max(...s.bets);
    const owe = toCall(s, player);
    const pay = (n: number) => ({
      chips: s.chips.map((c, i) => (i === player ? c - n : c)),
      bets: s.bets.map((b, i) => (i === player ? b + n : b)),
    });
    const acted = s.acted.map((v, i) => v || i === player);
    let next: PokerState;
    switch (a?.type) {
      case "check":
        if (owe > 0) return { ok: false, reason: "チェックはできません" };
        next = { ...s, acted, last: { seat: player, what: "check", n: 0 } };
        break;
      case "call":
        if (owe <= 0) return { ok: false, reason: "コールはできません" };
        next = { ...s, ...pay(owe), acted, last: { seat: player, what: "call", n: owe } };
        break;
      case "bet":
        if (!canBet(s, player)) return { ok: false, reason: "ベットはできません" };
        next = { ...s, ...pay(BET), acted: s.acted.map((_, i) => i === player), last: { seat: player, what: "bet", n: BET } };
        break;
      case "raise":
        if (!canRaise(s, player)) return { ok: false, reason: "レイズはできません" };
        next = { ...s, ...pay(owe + BET), raises: s.raises + 1, acted: s.acted.map((_, i) => i === player), last: { seat: player, what: "raise", n: top + BET } };
        break;
      case "fold":
        next = { ...s, folded: s.folded.map((f, i) => f || i === player), acted, last: { seat: player, what: "fold", n: 0 } };
        break;
      default:
        return { ok: false, reason: "その操作はできません" };
    }
    return { ok: true, state: afterBet(next) };
  },
  getTurn: (s) => (s.over || s.phase === "swap" || s.phase === "show" ? -1 : s.turn),
  getActors: actorsOf,
  // 山札と、ほかの人の手札は隠す。見せ合いでは、降りていない人の手札を見せる
  view: (s, seat) => ({
    ...hideSeed(s),
    deck: hideAll(s.deck, HIDDEN),
    hands: s.hands.map((h, p) => (p === seat || (s.phase === "show" && s.inHand[p] && !s.folded[p]) ? h : hideAll(h, HIDDEN))),
  }),
  getResult: (s) => (s.over ? rankResult(s.chips, (i) => labelOf(s.names, i), "枚", "残ったチップ") : null),
  // CPU（テスト用）：役の強さで賭け方を決める。交換はそろっていないカードを替える
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.phase === "show") return { type: "next" };
    const hand = s.hands[p];
    if (s.phase === "swap") {
      const counts = new Map<number, number>();
      hand.forEach((id) => counts.set(high(id), (counts.get(high(id)) ?? 0) + 1));
      const sc = scoreOf(hand)[0];
      if (sc >= 4) return { type: "swap", cards: [] };
      return { type: "swap", cards: hand.filter((id) => counts.get(high(id)) === 1 && (sc > 0 || high(id) < 12)) };
    }
    const sc = scoreOf(hand)[0] + rand() * 1.2;
    const owe = toCall(s, p);
    if (owe === 0) return sc > 1.6 && canBet(s, p) ? { type: "bet" } : { type: "check" };
    if (sc > 2.4 && canRaise(s, p)) return { type: "raise" };
    if (sc > 0.8 || (owe <= 2 && rand() < 0.5)) return { type: "call" };
    return { type: "fold" };
  },
});
