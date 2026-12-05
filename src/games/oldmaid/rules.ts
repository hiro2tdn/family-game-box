import { randInt } from "../../platform/kit/cpu";
import { shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";

/**
 * ジョーカーのこし：となりの人の手札から1枚ひき、同じ数の2枚がそろったらすてる。
 * 手札がなくなったらあがり。最後にジョーカーを持っていた人の負け
 * カードは 1〜12 が2枚ずつ（あかい組とあおい組）とジョーカー1枚
 */
export const RANKS = 12;
export const JOKER = RANKS * 2;
export const rankOf = (id: number) => (id === JOKER ? 0 : (id % RANKS) + 1);

export interface OldMaidState extends PartyBase {
  hands: number[][];
  turn: number;
  /** あがった順 */
  out: number[];
  last: { seat: number; from: number; pair: boolean } | null;
}
export type OldMaidAction = { type: "draw"; index: number };

/** 同じ数の2枚をすてる */
function dropPairs(hand: number[]): number[] {
  const out: number[] = [];
  for (const c of hand) {
    const k = out.findIndex((x) => rankOf(x) === rankOf(c) && c !== JOKER);
    if (k >= 0) out.splice(k, 1);
    else out.push(c);
  }
  return out;
}
const playing = (s: OldMaidState) => s.hands.map((h, i) => (h.length > 0 ? i : -1)).filter((i) => i >= 0);
export const isOver = (s: OldMaidState) => playing(s).length <= 1;
/** p の次の、まだ手札のある人（ひく相手） */
export function targetOf(s: { hands: number[][]; players: number }, p: number): number {
  for (let k = 1; k < s.players; k++) {
    const q = (p + k) % s.players;
    if (s.hands[q].length > 0) return q;
  }
  return -1;
}

export const rules = defineRules<OldMaidState, OldMaidAction, Record<string, never>>({
  id: "oldmaid",
  name: "ジョーカーのこし",
  category: "cards",
  description: "となりの人の手札から1枚ずつひき、同じ数がそろったらすてる。最後にジョーカーがのこった人の負け（3〜4人。足りない席は CPU）",
  howToPlay: [
    `カードは 1〜${RANKS} が2枚ずつと、ジョーカーが1枚。はじめに全部配り、同じ数の2枚はすてます。`,
    "自分の番に、次の人の手札（うら向き）から1枚えらんでひきます。同じ数がそろったら2枚ともすてます。",
    "手札がなくなったらあがり。最後にジョーカーを持っていた人の負けで、ほかのみんなの勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    const deck = shuffledIds(RANKS * 2 + 1, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => dropPairs(deck.filter((_c, i) => i % base.players === p)));
    const s: OldMaidState = { ...base, hands, turn: 0, out: [], last: null };
    const out = hands.map((h, i) => (h.length === 0 ? i : -1)).filter((i) => i >= 0);
    const turn = hands[0].length ? 0 : targetOf(s, 0);
    return { ...s, out, turn };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    const from = targetOf(s, player);
    if (a?.type !== "draw" || !Number.isInteger(a.index) || a.index < 0 || a.index >= s.hands[from].length) return { ok: false, reason: "その操作はできません" };
    const card = s.hands[from][a.index];
    const hands = s.hands.map((h) => [...h]);
    hands[from].splice(a.index, 1);
    const before = hands[player].length;
    hands[player] = dropPairs([...hands[player], card]);
    const pair = hands[player].length < before + 1;
    const out = [...s.out];
    for (const q of [player, from]) if (hands[q].length === 0 && !out.includes(q)) out.push(q);
    const next: OldMaidState = { ...s, hands, out, last: { seat: player, from, pair } };
    const turn = hands[player].length ? targetOf(next, player) : targetOf(next, player);
    return { ok: true, state: { ...next, turn } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s): GameResult | null => {
    if (!isOver(s)) return null;
    const loser = playing(s)[0] ?? -1;
    const winners = Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== loser);
    const order = [...s.out, ...winners.filter((w) => !s.out.includes(w))];
    return {
      winner: null,
      winners,
      reason: loser >= 0 ? `ジョーカーがのこったのは ${labelOf(s.names, loser)}` : "みんなあがり",
      details: [...order.map((p, i) => `${i + 1}ばんにあがり　${labelOf(s.names, p)}`), ...(loser >= 0 ? [`ジョーカー　${labelOf(s.names, loser)}`] : [])],
    };
  },
  cpuAction: (s, p, seed) => ({ type: "draw", index: randInt(seededRandom(seed), 0, s.hands[targetOf(s, p)].length - 1) }),
});
