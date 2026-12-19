import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { pick } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { mixSeed, seededRandom } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";
import { HIDDEN, hideAll, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * ページワン：手札7枚。親が1枚出し、ほかの人は順に同じマークを1枚ずつ出す（なければ出せるまで山から引く）。
 * 1周したら、親のマークで一番強い数（強さ 2 < 3 < … < 13 < 1）を出した人が次の親。
 * 残り1枚になる出し方のときは「ページワン！」と言う（言わなかったら山から5枚引く）。最初に手札がなくなった人の勝ち
 */
export const RANKS = 13;
export const HAND = 7;
export const PENALTY = 5;
export const card = (id: number) => cardOf(id, RANKS);
/** 強さ（1 が一番強い） */
export const powerOf = (id: number) => (card(id).rank === 1 ? 14 : card(id).rank);

export interface PageState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  hands: number[][];
  /** 山（後ろから引く） */
  stock: number[];
  /** 流したカード（山がなくなったら混ぜて山にする） */
  discard: number[];
  /** 山を作り直した回数 */
  remakes: number;
  /** この周に出たカード（最初が親） */
  table: { seat: number; id: number }[];
  turn: number;
  over: boolean;
  /** 前の周（流したカードと次の親） */
  prev: { cards: { seat: number; id: number }[]; winner: number } | null;
  last: { seat: number; kind: "play" | "draw" | "penalty"; id?: number; call?: boolean } | null;
}
export type PageAction = { type: "play"; id: number; call?: boolean } | { type: "draw" };

/** 親のマーク（親ならまだない） */
export const leadSuitOf = (s: PageState) => (s.table.length ? card(s.table[0].id).suit : -1);
/** 山とすて札が両方ともない（引けない） */
const noStock = (s: PageState) => s.stock.length === 0 && s.discard.length === 0;
/** 今出せるカード */
export function playable(s: PageState, seat: number): number[] {
  const hand = s.hands[seat];
  const suit = leadSuitOf(s);
  if (suit < 0) return hand;
  const follow = hand.filter((id) => card(id).suit === suit);
  // 同じマークがなく、山も残っていなければ、何でも出せる（その周では勝てない）
  return follow.length || !noStock(s) ? follow : hand;
}

/** 山から n 枚引く（山がなくなったら、流したカードを混ぜて作り直す） */
function draw(s: PageState, seat: number, n: number): PageState {
  let { stock, discard, remakes } = s;
  const got: number[] = [];
  for (let k = 0; k < n; k++) {
    if (!stock.length && discard.length) {
      remakes++;
      const order = shuffledIds(discard.length, seededRandom(mixSeed(s.seed, remakes)));
      stock = order.map((i) => discard[i]);
      discard = [];
    }
    if (!stock.length) break;
    got.push(stock[stock.length - 1]);
    stock = stock.slice(0, -1);
  }
  return { ...s, stock, discard, remakes, hands: s.hands.map((h, i) => (i === seat ? [...h, ...got] : h)) };
}

export const rules = defineRules<PageState, PageAction, Record<string, never>>({
  id: "pageone",
  name: "ページワン",
  category: "classic",
  description: "親と同じマークを順に出し、一番強い数を出した人が次の親。最初に手札がなくなった人の勝ち",
  howToPlay: [
    `手札は${HAND}枚。最初の親は好きなカードを1枚出します。`,
    "ほかの人は順番に、親と同じマークのカードを1枚出します。同じマークがなければ、出せるまで山から1枚ずつ引きます（山がなくなったら、流したカードを混ぜて山にします。それもなければ、何を出してもかまいません）。",
    "みんなが1枚ずつ出したら、親のマークで一番強い数を出した人が、次の親になります（強さは 2 < 3 < … < 13 < 1）。出たカードは流します。",
    `出すと残り1枚になるときは「ページワン！」のボタンで出します。言わずに出したら、山から${PENALTY}枚引きます。`,
    "最初に手札がなくなった人の勝ち。ほかの人は、残りの枚数が少ない順です。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(52, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => deck.slice(p * HAND, (p + 1) * HAND));
    return { ...base, seed, hands, stock: deck.slice(base.players * HAND), discard: [], remakes: 0, table: [], turn: 0, over: false, prev: null, last: null };
  },
  ...turnRules(
    (s) => s.over,
    (s, a, player) => {
      if (a?.type === "draw") {
        if (playable(s, player).length) return { ok: false, reason: "出せるカードがあります" };
        if (noStock(s)) return { ok: false, reason: "山がありません" };
        return { ok: true, state: { ...draw(s, player, 1), last: { seat: player, kind: "draw" } } };
      }
      if (a?.type !== "play" || !playable(s, player).includes(a.id)) return { ok: false, reason: "そのカードは出せません" };
      const hand = s.hands[player].filter((x) => x !== a.id);
      let next: PageState = { ...s, hands: s.hands.map((h, i) => (i === player ? hand : h)), table: [...s.table, { seat: player, id: a.id }] };
      if (!hand.length) return { ok: true, state: { ...next, over: true, last: { seat: player, kind: "play", id: a.id, call: !!a.call } } };
      // 残り1枚なのに「ページワン！」と言わなかった
      const forgot = hand.length === 1 && !a.call;
      if (forgot) next = draw(next, player, PENALTY);
      const last = { seat: player, kind: forgot ? ("penalty" as const) : ("play" as const), id: a.id, call: !!a.call };
      if (next.table.length < s.players) return { ok: true, state: { ...next, turn: nextSeat(s, player), last } };
      // 1周した：親のマークで一番強い人が次の親
      const suit = card(next.table[0].id).suit;
      const winner = next.table.filter((x) => card(x.id).suit === suit).reduce((b, x) => (powerOf(x.id) > powerOf(b.id) ? x : b)).seat;
      return {
        ok: true,
        state: { ...next, discard: [...next.discard, ...next.table.map((x) => x.id)], table: [], turn: winner, prev: { cards: next.table, winner }, last },
      };
    },
  ),
  // 山と、ほかの人の手札は隠す
  view: (s, seat) => ({ ...hideSeed(s), stock: hideAll(s.stock, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s): GameResult | null => {
    if (!s.over) return null;
    const order = Array.from({ length: s.players }, (_, i) => i).sort((a, b) => s.hands[a].length - s.hands[b].length);
    return { winner: order[0], reason: "最初に手札がなくなった人", details: order.map((i, k) => `${k + 1}位　${labelOf(s.names, i)}　残り${s.hands[i].length}枚`) };
  },
  // CPU：親なら弱いカード、ついていくときは勝てそうなら強いカード、無理なら弱いカード。ページワンはたいてい言う
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const can = playable(s, p);
    if (!can.length) return { type: "draw" };
    const sorted = [...can].sort((a, b) => powerOf(a) - powerOf(b));
    const id = s.table.length && rand() < 0.5 ? sorted[sorted.length - 1] : rand() < 0.8 ? sorted[0] : pick(sorted, rand);
    return { type: "play", id, call: rand() < 0.9 };
  },
});
