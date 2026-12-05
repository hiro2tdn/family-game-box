import { cardOf, shuffledIds, sortHand, makeDeck } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * そろえて出し：手札7まい。自分の番には、山札かすて札から1まいひき、そろった組（同じ数3まい以上、または同じマークで続いた数3まい以上）を出してよい。
 * さいごに1まいすてて番がおわる。さきに手札をなくした人の勝ち（山札がなくなったら、手札の少ない人の勝ち）
 */
export const HAND = 7;
const DECK = makeDeck();
export interface RummyState extends PartyBase {
  stock: number[];
  discard: number[];
  hands: number[][];
  /** 場に出した組（席ごと） */
  melds: number[][][];
  turn: number;
  phase: "draw" | "play";
  winner: number;
  over: boolean;
  /** 直前にひいたすて札（そのまますてるのはだめ） */
  tookDiscard: number;
}
export type RummyAction = { type: "draw"; from: "stock" | "discard" } | { type: "meld"; ids: number[] } | { type: "discard"; id: number };

export function isMeld(ids: number[]): boolean {
  if (ids.length < 3 || new Set(ids).size !== ids.length) return false;
  const cs = ids.map((i) => cardOf(i));
  if (cs.every((c) => c.rank === cs[0].rank)) return true;
  if (!cs.every((c) => c.suit === cs[0].suit)) return false;
  const rs = cs.map((c) => c.rank).sort((a, b) => a - b);
  return rs.every((r, k) => k === 0 || r === rs[k - 1] + 1);
}
/** 手札の中から見つかる組（同じ数→続き数の順に、なるべく多く） */
export function findMelds(hand: number[]): number[][] {
  const left = [...hand];
  const out: number[][] = [];
  for (let rank = 13; rank >= 1; rank--) {
    const same = left.filter((i) => cardOf(i).rank === rank);
    if (same.length >= 3) {
      out.push(same);
      same.forEach((i) => left.splice(left.indexOf(i), 1));
    }
  }
  for (let suit = 0; suit < 4; suit++) {
    const ranks = left.filter((i) => cardOf(i).suit === suit).sort((a, b) => a - b);
    let run: number[] = [];
    for (const i of ranks) {
      if (run.length && cardOf(i).rank !== cardOf(run[run.length - 1]).rank + 1) {
        if (run.length >= 3) out.push(run);
        run = [];
      }
      run.push(i);
    }
    if (run.length >= 3) out.push(run);
  }
  return out;
}
export const isOver = (s: RummyState) => s.over;
const cardsLeft = (s: RummyState) => s.hands.map((h) => h.length);

export const rules = defineRules<RummyState, RummyAction, Record<string, never>>({
  id: "rummy",
  name: "そろえて出し",
  category: "cards",
  description: "1まいひいて、そろった組を出して、1まいすてる。さきに手札をなくした人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `手札は${HAND}まい。自分の番には、山札かすて札（いちばん上）から1まいひきます。`,
    "そろった組（同じ数が3まい以上、または同じマークで続いた数が3まい以上）があれば、えらんで「出す」で場に出せます。",
    "さいごに1まいえらんで「すてる」と番がおわります（ひいたすて札をそのまますてるのはだめ）。さきに手札がなくなった人の勝ち。",
    "山札がなくなったらおわりで、手札の少ない人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(52, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_x, i) => sortHand(deck.slice(i * HAND, (i + 1) * HAND), DECK));
    const rest = deck.slice(base.players * HAND);
    return { ...base, stock: rest.slice(1), discard: [rest[0]], hands, melds: Array.from({ length: base.players }, () => []), turn: 0, phase: "draw", winner: -1, over: false, tookDiscard: -1 };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    const hand = s.hands[player];
    if (a?.type === "draw" && s.phase === "draw") {
      if (a.from === "stock") {
        if (!s.stock.length) return { ok: true, state: { ...s, over: true } };
        return { ok: true, state: { ...s, stock: s.stock.slice(1), hands: s.hands.map((h, i) => (i === player ? sortHand([...h, s.stock[0]], DECK) : h)), phase: "play", tookDiscard: -1 } };
      }
      if (a.from === "discard" && s.discard.length) {
        const top = s.discard[s.discard.length - 1];
        return { ok: true, state: { ...s, discard: s.discard.slice(0, -1), hands: s.hands.map((h, i) => (i === player ? sortHand([...h, top], DECK) : h)), phase: "play", tookDiscard: top } };
      }
      return { ok: false, reason: "そこからはひけません" };
    }
    if (a?.type === "meld" && s.phase === "play") {
      if (!Array.isArray(a.ids) || !a.ids.every((i) => hand.includes(i)) || !isMeld(a.ids)) return { ok: false, reason: "そろった組ではありません" };
      const left = hand.filter((i) => !a.ids.includes(i));
      const next = { ...s, hands: s.hands.map((h, i) => (i === player ? left : h)), melds: s.melds.map((m, i) => (i === player ? [...m, a.ids] : m)) };
      return { ok: true, state: left.length ? next : { ...next, winner: player, over: true } };
    }
    if (a?.type === "discard" && s.phase === "play") {
      if (!hand.includes(a.id) || (a.id === s.tookDiscard && hand.length > 1)) return { ok: false, reason: "そのカードはすてられません" };
      const left = hand.filter((i) => i !== a.id);
      const next: RummyState = { ...s, hands: s.hands.map((h, i) => (i === player ? left : h)), discard: [...s.discard, a.id], phase: "draw", turn: nextSeat(s, player), tookDiscard: -1 };
      if (!left.length) return { ok: true, state: { ...next, winner: player, over: true } };
      if (!next.stock.length) return { ok: true, state: { ...next, over: true } };
      return { ok: true, state: next };
    }
    return { ok: false, reason: "いまはできません" };
  },
  getTurn: (s) => (s.over ? -1 : s.turn),
  getResult: (s) =>
    !s.over ? null : s.winner >= 0 ? { winner: s.winner, reason: `${labelOf(s.names, s.winner)}の手札がなくなった` } : rankResult(cardsLeft(s), (i) => labelOf(s.names, i), "まい", "山札がなくなった（手札の少ない人の勝ち）", true),
  // CPU：すて札で組ができるならひく。組があれば出す。すてるのは、ほかのカードとつながりのいちばん少ない（同じなら大きい）カード
  cpuAction: (s, p) => {
    const hand = s.hands[p];
    if (s.phase === "draw") {
      const top = s.discard[s.discard.length - 1];
      if (top !== undefined && findMelds([...hand, top]).some((m) => m.includes(top))) return { type: "draw", from: "discard" };
      return { type: "draw", from: "stock" };
    }
    const melds = findMelds(hand);
    if (melds.length) return { type: "meld", ids: melds[0] };
    const link = (i: number) => {
      const c = cardOf(i);
      return hand.filter((j) => j !== i && (cardOf(j).rank === c.rank || (cardOf(j).suit === c.suit && Math.abs(cardOf(j).rank - c.rank) <= 2))).length;
    };
    const can = hand.filter((i) => i !== s.tookDiscard || hand.length === 1);
    const id = can.reduce((b, i) => (link(i) < link(b) || (link(i) === link(b) && cardOf(i).rank > cardOf(b).rank) ? i : b), can[0]);
    return { type: "discard", id };
  },
});
