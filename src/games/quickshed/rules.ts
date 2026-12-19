import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideSeed } from "../../platform/kit/hide";

/**
 * 早出し（2〜4人）：真ん中に場札が2つ。みんな同時に、自分の表向きの4枚から、場札と1つちがいの数（13 と 1 はつながる）を出していく。
 * 出したら自分の山から1枚めくって補う。だれも出せなくなったら、場札の山から新しい場札を2枚めくる。
 * 自分のカード（表の4枚と山）を最初になくした人の勝ち。場札の山もなくなったら、残りが少ない人の勝ち
 */
export const RANKS = 13;
export const SLOTS = 4;
export const card = (id: number) => cardOf(id, RANKS);
export const fits = (a: number, b: number) => {
  const d = Math.abs(card(a).rank - card(b).rank);
  return d === 1 || d === RANKS - 1;
};

export interface ShedState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 場札（いちばん上の番号） */
  piles: [number, number];
  /** 場札の山（だれも出せないときにめくる） */
  spare: number[];
  /** 席ごとの表の4枚（空は null） */
  slots: (number | null)[][];
  /** 席ごとの山 */
  stocks: number[][];
  plays: number;
  /** だれも出せなくなって、めくり直した回数 */
  flips: number;
  last: { seat: number; card: number; pile: number } | null;
  over: boolean;
}
export type ShedAction = { type: "play"; card: number; pile: 0 | 1; top: number };

export const leftOf = (s: ShedState, seat: number) => s.slots[seat].filter((c) => c !== null).length + s.stocks[seat].length;
export const playableOf = (s: ShedState, seat: number): { card: number; pile: 0 | 1 }[] =>
  s.slots[seat].flatMap((c) => (c === null ? [] : ([0, 1] as const).filter((p) => fits(c, s.piles[p])).map((pile) => ({ card: c, pile }))));

/** だれも出せなければ、場札をめくり直す（山がなければ終わり） */
function unstick(s: ShedState): ShedState {
  let st = s;
  while (!st.over && Array.from({ length: st.players }, (_, i) => playableOf(st, i).length).every((n) => n === 0)) {
    if (st.spare.length < 2) return { ...st, over: true };
    const spare = [...st.spare];
    st = { ...st, piles: [spare.pop()!, spare.pop()!], spare, flips: st.flips + 1 };
  }
  return st;
}

export const rules = defineRules<ShedState, ShedAction, Record<string, never>>({
  id: "quickshed",
  name: "早出し",
  category: "cards",
  description: "みんな同時に、場札と1つちがいのカードをどんどん出す。先に全部出しきった人の勝ち",
  howToPlay: [
    "真ん中に場札が2つあります。自分の表向きの4枚から、どちらかの場札と1つちがいの数のカードを出します（13 と 1 もつながります）。",
    "順番はありません。みんな同時に、早い者勝ちで出します。出したら自分の山から1枚めくって補います。",
    "だれも出せなくなったら、場札の山から新しい場札を2枚めくります。",
    "自分のカードを最初に全部出しきった人の勝ち。場札の山もなくなったら、残りの少ない人の勝ちです。",
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const n = base.players;
    const deck = shuffledIds(52, seededRandom(seed));
    const each = Math.floor((52 - 12) / n);
    const own = Array.from({ length: n }, () => deck.splice(deck.length - each, each));
    const slots = own.map((o) => o.splice(o.length - SLOTS, SLOTS) as (number | null)[]);
    const piles: [number, number] = [deck.pop()!, deck.pop()!];
    const s: ShedState = { ...base, seed, piles, spare: deck, slots, stocks: own, plays: 0, flips: 0, last: null, over: false };
    return unstick(s);
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type !== "play" || (a.pile !== 0 && a.pile !== 1)) return { ok: false, reason: "その操作はできません" };
    // 出そうとした場札が、もうほかの人に変えられていたら出せない（早い者勝ち）
    if (s.piles[a.pile] !== a.top) return { ok: false, reason: "先に出されました" };
    const at = s.slots[player].indexOf(a.card);
    if (at < 0 || !fits(a.card, s.piles[a.pile])) return { ok: false, reason: "そのカードは出せません" };
    const stock = [...s.stocks[player]];
    const refill = stock.length ? stock.pop()! : null;
    const slots = s.slots.map((sl, i) => (i === player ? sl.map((c, k) => (k === at ? refill : c)) : sl));
    const piles: [number, number] = a.pile === 0 ? [a.card, s.piles[1]] : [s.piles[0], a.card];
    const next: ShedState = { ...s, piles, slots, stocks: s.stocks.map((st, i) => (i === player ? stock : st)), plays: s.plays + 1, last: { seat: player, card: a.card, pile: a.pile } };
    if (leftOf(next, player) === 0) return { ok: true, state: { ...next, over: true } };
    return { ok: true, state: unstick(next) };
  },
  getTurn: () => -1,
  getActors: (s) => (s.over ? [] : Array.from({ length: s.players }, (_, i) => i).filter((i) => playableOf(s, i).length > 0)),
  // 場札の山と、みんなの山は隠す（並べたカードは表向き）
  view: (s) => ({ ...hideSeed(s), spare: hideAll(s.spare, HIDDEN), stocks: s.stocks.map((st) => hideAll(st, HIDDEN)) }),
  getResult: (s) => (s.over ? rankResult(s.slots.map((_, i) => leftOf(s, i)), (i) => labelOf(s.names, i), "枚", "残ったカード", true) : null),
  cpuAction: (s, p, seed) => {
    const opts = playableOf(s, p);
    const m = opts[Math.floor(seededRandom(seed)() * opts.length)];
    return { type: "play", card: m.card, pile: m.pile, top: s.piles[m.pile] };
  },
});
