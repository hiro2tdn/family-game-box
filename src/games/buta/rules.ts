import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * ぶたのしっぽ：トランプ（1〜10の40枚）を裏向きで輪に並べる。
 * 自分の番に、輪から1枚めくって真ん中の山に出す（手札があれば、代わりに手札から1枚出してもよい）。
 * 山の一番上と同じマークか同じ数なら、山を全部引き取って手札にする。輪がなくなったとき、手札の一番少ない人の勝ち
 */
export const RANKS = 10;
export const COUNT = RANKS * 4;
/** これだけ出しても輪がなくならなければ終わり（手札の出し合いがずっと続かないように） */
export const MAX_TURNS = 300;
export const card = (id: number) => cardOf(id, RANKS);
/** a を出したとき、山の一番上 top とそろうか（同じマークか同じ数） */
export const matches = (a: number, top: number | undefined) => top !== undefined && (card(a).suit === card(top).suit || card(a).rank === card(top).rank);

export interface ButaState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 輪のカード（めくったところは null。めくるまでは view で隠す） */
  ring: (number | null)[];
  /** 真ん中の山（表向き。最後が一番上） */
  pile: number[];
  hands: number[][];
  turn: number;
  turns: number;
  last: { seat: number; id: number; from: "ring" | "hand"; took: number } | null;
}
export type ButaAction = { type: "flip"; at: number } | { type: "play"; id: number };

export const ringLeft = (s: ButaState) => s.ring.filter((x) => x !== null).length;
export const isOver = (s: ButaState) => ringLeft(s) === 0 || s.turns >= MAX_TURNS;

function put(s: ButaState, id: number, player: number, from: "ring" | "hand", ring: (number | null)[], hand: number[]): ButaState {
  const top = s.pile[s.pile.length - 1];
  const hit = matches(id, top);
  const pile = hit ? [] : [...s.pile, id];
  const took = hit ? s.pile.length + 1 : 0;
  const mine = hit ? [...hand, ...s.pile, id] : hand;
  return {
    ...s,
    ring,
    pile,
    hands: s.hands.map((h, i) => (i === player ? mine : h)),
    turn: nextSeat(s, s.turn),
    turns: s.turns + 1,
    last: { seat: player, id, from, took },
  };
}

export const rules = defineRules<ButaState, ButaAction, Record<string, never>>({
  id: "buta",
  name: "ぶたのしっぽ",
  category: "classic",
  description: "輪に並べたカードを1枚ずつめくって出す。山の一番上と同じマークか同じ数なら、山を全部引き取る。手札の少ない人の勝ち",
  howToPlay: [
    `1〜10のトランプ${COUNT}枚を、裏向きで輪に並べます。`,
    "自分の番に、輪から好きなカードを1枚めくって、真ん中の山に表向きで出します。",
    "出したカードが山の一番上と同じマークか同じ数なら、山を全部引き取って自分の手札にします。",
    "手札がある人は、輪からめくる代わりに、手札から1枚出してもかまいません（同じマークか同じ数なら、やっぱり山を引き取ります）。",
    "輪のカードがなくなったら終わり。手札の一番少ない人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, ring: shuffledIds(COUNT, seededRandom(seed)), pile: [], hands: Array.from({ length: base.players }, () => []), turn: 0, turns: 0, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type === "flip") {
      const id = Number.isInteger(a.at) ? s.ring[a.at] : undefined;
      if (id === undefined || id === null) return { ok: false, reason: "そのカードはめくれません" };
      return { ok: true, state: put(s, id, player, "ring", s.ring.map((x, i) => (i === a.at ? null : x)), s.hands[player]) };
    }
    if (a?.type === "play") {
      if (!s.hands[player].includes(a.id)) return { ok: false, reason: "そのカードは持っていません" };
      return { ok: true, state: put(s, a.id, player, "hand", s.ring, s.hands[player].filter((x) => x !== a.id)) };
    }
    return { ok: false, reason: "その操作はできません" };
  }),
  // 輪のカードと、ほかの人の手札は隠す（手札の枚数はわかる）
  view: (s, seat) => ({ ...hideSeed(s), ring: s.ring.map((x) => (x === null ? null : HIDDEN)), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) => (isOver(s) ? rankResult(s.hands.map((h) => h.length), (i) => labelOf(s.names, i), "枚", "手札の少なさ", true) : null),
  // CPU：山とそろわない手札があれば出す。なければ輪からめくる
  cpuAction: (s, p, seed) => {
    const top = s.pile[s.pile.length - 1];
    const safe = s.hands[p].find((id) => !matches(id, top));
    if (safe !== undefined && s.turns % 5 !== 4) return { type: "play", id: safe };
    const open = s.ring.flatMap((x, i) => (x === null ? [] : [i]));
    if (open.length === 0) return { type: "play", id: s.hands[p][0] };
    return { type: "flip", at: open[Math.floor(seededRandom(seed)() * open.length)] };
  },
});
