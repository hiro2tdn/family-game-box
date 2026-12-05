import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds, SUITS } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * トリックとり：順番に1枚ずつ出し、いちばん強いカードを出した人がその回（トリック）を取る。
 * 最初に出たマークと同じマークがあれば、それを出す。「ほし」は切り札（どのマークより強い）
 * カードは 4マーク × 1〜10。1人 HAND 枚ずつ配り、HAND 回で取ったトリックの多い人の勝ち
 */
export const RANKS = 10;
export const HAND = 8;
export const TRUMP = 0;
export const card = (id: number) => cardOf(id, RANKS);

export interface TricksState extends PartyBase {
  hands: number[][];
  /** 今の回に出たカード（出した順）。lead はこの回の最初の人 */
  table: { seat: number; id: number }[];
  lead: number;
  turn: number;
  won: number[];
  /** 前の回（見せるため） */
  prev: { cards: { seat: number; id: number }[]; winner: number } | null;
}
export type TricksAction = { type: "play"; id: number };

export const isOver = (s: TricksState) => s.hands.every((h) => h.length === 0) && s.table.length === 0;

/** 出せるカード（最初のマークがあれば、そのマークだけ） */
export function playable(s: TricksState, p: number): number[] {
  const hand = s.hands[p];
  if (s.table.length === 0) return hand;
  const suit = card(s.table[0].id).suit;
  const follow = hand.filter((id) => card(id).suit === suit);
  return follow.length ? follow : hand;
}

/** その回で勝つカードを出した人 */
export function winnerOf(table: { seat: number; id: number }[]): number {
  const lead = card(table[0].id).suit;
  const power = (id: number) => {
    const c = card(id);
    return c.suit === TRUMP ? 100 + c.rank : c.suit === lead ? c.rank : 0;
  };
  return table.reduce((best, x) => (power(x.id) > power(best.id) ? x : best)).seat;
}

export const rules = defineRules<TricksState, TricksAction, Record<string, never>>({
  id: "tricks",
  name: "トリックとり",
  category: "cards",
  description: "順番に1枚ずつ出して、いちばん強いカードを出した人がその回を取る。取った回の多い人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS}。1人${HAND}枚ずつ配ります。`,
    "1回ごとに、みんなが1枚ずつ出します。最初の人は何を出してもよく、あとの人は最初のカードと同じマークがあれば、それを出します（なければ何でも）。",
    `最初のマークでいちばん大きい数を出した人がその回を取ります。ただし「${SUITS[TRUMP].name}」は切り札で、どのマークより強い（「${SUITS[TRUMP].name}」どうしなら大きい数）。`,
    `取った人が次の回の最初。${HAND}回やって、取った回の多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(RANKS * 4, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => deck.slice(p * HAND, (p + 1) * HAND));
    return { ...base, hands, table: [], lead: 0, turn: 0, won: Array(base.players).fill(0), prev: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "play" || !playable(s, player).includes(a.id)) return { ok: false, reason: "そのカードは出せません" };
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => x !== a.id) : h));
    const table = [...s.table, { seat: player, id: a.id }];
    if (table.length < s.players) return { ok: true, state: { ...s, hands, table, turn: nextSeat(s, player) } };
    const w = winnerOf(table);
    return { ok: true, state: { ...s, hands, table: [], lead: w, turn: w, won: s.won.map((x, i) => (i === w ? x + 1 : x)), prev: { cards: table, winner: w } } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.won, (i) => labelOf(s.names, i), "回", "取った回の数") : null),
  // CPU：勝てるなら勝てるいちばん弱いカード。勝てないなら、いちばん弱いカード
  cpuAction: (s, p, seed) => {
    const options = playable(s, p);
    const rand = seededRandom(seed);
    const strength = (id: number) => (card(id).suit === TRUMP ? 20 : 0) + card(id).rank;
    if (s.table.length === 0) return { type: "play", id: pickBest(options, (id) => (card(id).suit !== TRUMP ? card(id).rank : -5), rand) };
    const wins = options.filter((id) => winnerOf([...s.table, { seat: p, id }]) === p);
    if (wins.length) return { type: "play", id: pickBest(wins, (id) => -strength(id), rand) };
    return { type: "play", id: pickBest(options, (id) => -strength(id), rand) };
  },
});
