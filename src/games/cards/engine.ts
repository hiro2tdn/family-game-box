import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { ApplyResult, GameResult } from "../../platform/types";

import { SEAT_NAMES } from "../../platform/kit/party";
export { SEAT_NAMES };

/** カードの色（4色） */
export const SUITS = [
  { name: "あか", color: "#e8574a" },
  { name: "あお", color: "#3f7fc8" },
  { name: "きいろ", color: "#e9b521" },
  { name: "みどり", color: "#3a9a5c" },
];
/** 最初に配る枚数 */
export const HAND = 7;

/** カード：色（0〜3。どれでもカードは -1）と数（1〜9。どれでもカードは 0） */
export interface Card {
  suit: number;
  num: number;
}
/** カードの一覧（番号 → カード）。4色×1〜9が2枚ずつと、どれでもカード4枚 */
export const DECK: Card[] = [
  ...[0, 1, 2, 3].flatMap((suit) => [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((num) => [{ suit, num }, { suit, num }])),
  ...[0, 1, 2, 3].map(() => ({ suit: -1, num: 0 })),
];
export const isWild = (id: number) => DECK[id].suit < 0;

export type CardsAction = { type: "play"; card: number; suit?: number } | { type: "draw" };

export interface CardsState {
  players: number;
  names: string[];
  seed: number;
  /** 山札（後ろから引く） */
  deck: number[];
  /** 席ごとの手札 */
  hands: number[][];
  /** 出したカード（後ろがいちばん上） */
  pile: number[];
  /** 今の色（どれでもカードのあとは、出した人がえらんだ色） */
  suit: number;
  turn: number;
  /** 山札を作りなおした回数（まぜ方のシードに使う） */
  reshuffles: number;
  /** 続けて「引けなかった（山札も出したカードもない）」番の数 */
  passes: number;
  last: { player: number; kind: "play"; card: number; suit: number } | { player: number; kind: "draw" | "pass" } | null;
  /** 手札がなくなった席（まだなら -1） */
  winner: number;
  /** 誰も引けず出せなくなって終わった */
  stuck: boolean;
}

export function createInitialState(seed: number, players: number, names: string[]): CardsState {
  const n = Math.max(2, Math.min(4, players));
  const deck = shuffled(DECK.map((_, i) => i), seededRandom(seed));
  const hands = Array.from({ length: n }, () => deck.splice(deck.length - HAND, HAND));
  // 最初の1枚は、どれでもカードでないものにする
  const first = deck.findIndex((id) => !isWild(id));
  const [top] = deck.splice(first, 1);
  return {
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    seed,
    deck,
    hands,
    pile: [top],
    suit: DECK[top].suit,
    turn: 0,
    reshuffles: 0,
    passes: 0,
    last: null,
    winner: -1,
    stuck: false,
  };
}

export const topCard = (s: CardsState) => s.pile[s.pile.length - 1];

/** 今出せるカードか：どれでもカード、今の色と同じ色、または上のカードと同じ数 */
export function canPlay(s: CardsState, id: number): boolean {
  const c = DECK[id];
  if (!c) return false;
  if (c.suit < 0) return true;
  const top = DECK[topCard(s)];
  return c.suit === s.suit || (top.num > 0 && c.num === top.num);
}

export const isOver = (s: CardsState) => s.winner >= 0 || s.stuck;

export function applyAction(s: CardsState, action: CardsAction, player: number): ApplyResult<CardsState> {
  if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== s.turn) return { ok: false, reason: "まだあなたの番ではありません" };
  const next = (player + 1) % s.players;
  if (action?.type === "play") {
    const id = action.card;
    const hand = s.hands[player];
    if (!hand.includes(id)) return { ok: false, reason: "そのカードは持っていません" };
    if (!canPlay(s, id)) return { ok: false, reason: "そのカードは今は出せません" };
    let suit = DECK[id].suit;
    if (suit < 0) {
      if (!Number.isInteger(action.suit) || action.suit! < 0 || action.suit! >= SUITS.length) return { ok: false, reason: "色をえらんでください" };
      suit = action.suit!;
    }
    const hands = s.hands.map((h, p) => (p === player ? h.filter((x) => x !== id) : h));
    const winner = hands[player].length === 0 ? player : -1;
    return {
      ok: true,
      state: { ...s, hands, pile: [...s.pile, id], suit, passes: 0, turn: winner >= 0 ? s.turn : next, winner, last: { player, kind: "play", card: id, suit } },
    };
  }
  if (action?.type === "draw") {
    let deck = s.deck;
    let pile = s.pile;
    let reshuffles = s.reshuffles;
    // 山札がなくなったら、出したカード（いちばん上はのこす）をまぜて山札にする
    if (deck.length === 0 && pile.length > 1) {
      deck = shuffled(pile.slice(0, -1), seededRandom(mixSeed(s.seed, ++reshuffles)));
      pile = pile.slice(-1);
    }
    if (deck.length === 0) {
      const passes = s.passes + 1;
      return { ok: true, state: { ...s, passes, stuck: passes >= s.players, turn: next, last: { player, kind: "pass" } } };
    }
    deck = [...deck];
    const card = deck.pop()!;
    const hands = s.hands.map((h, p) => (p === player ? [...h, card] : h));
    return { ok: true, state: { ...s, deck, pile, hands, reshuffles, passes: 0, turn: next, last: { player, kind: "draw" } } };
  }
  return { ok: false, reason: "その操作はできません" };
}

export const getTurn = (s: CardsState) => (isOver(s) ? -1 : s.turn);

export function getResult(s: CardsState): GameResult | null {
  if (!isOver(s)) return null;
  const counts = s.hands.map((h) => h.length);
  const r = rankResult(counts, (i) => s.names[i] || SEAT_NAMES[i], "枚", s.winner >= 0 ? "手札がなくなりました" : "もう誰もカードを引けません", true);
  return s.winner >= 0 ? { winner: s.winner, reason: r.reason, details: r.details } : r;
}
