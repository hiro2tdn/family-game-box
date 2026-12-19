import { pick, pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { HIDDEN, hideAll, hideHands } from "../../platform/kit/hide";

/**
 * ゴーフィッシュ：ほかの人に「○の数ある？」と聞いて、同じ数を4枚あつめる。
 * カードは 4マーク × 1〜13（52枚）。4枚そろったら1組。組の多い人の勝ち
 */
export const RANKS = 13;
export const rankOf = (id: number) => cardOf(id, RANKS).rank;

export interface GoFishState extends PartyBase {
  pile: number[];
  hands: number[][];
  books: number[][];
  turn: number;
  /** 聞いたことの記録（CPU が覚えるのにも使う） */
  last: { seat: number; target: number; rank: number; got: number; drew: boolean; again: boolean } | null;
  asks: { seat: number; rank: number }[];
}
export type GoFishAction = { type: "ask"; target: number; rank: number };

export const isOver = (s: GoFishState) => s.books.reduce((a, b) => a + b.length, 0) >= RANKS;
export const bookCount = (s: GoFishState) => s.books.map((b) => b.length);

/** 4枚そろった数をはずして、組にする */
function collect(hand: number[], books: number[]): [number[], number[]] {
  const nb = [...books];
  let h = hand;
  for (let r = 1; r <= RANKS; r++) {
    if (h.filter((c) => rankOf(c) === r).length === 4) {
      h = h.filter((c) => rankOf(c) !== r);
      nb.push(r);
    }
  }
  return [h, nb];
}

/** 手札がなくなった人は山から1枚ひく。番の人が聞けないなら、次の人へ */
function settle(s: GoFishState): GoFishState {
  const hands = s.hands.map((h) => [...h]);
  const pile = [...s.pile];
  for (let p = 0; p < s.players; p++) if (hands[p].length === 0 && pile.length) hands[p].push(pile.pop()!);
  let next = { ...s, hands, pile };
  // 手札がない人は飛ばす（みんなないときは、組がそろっているので終わり）
  for (let k = 0; k < s.players && next.hands[next.turn].length === 0; k++) next = { ...next, turn: nextSeat(next, next.turn) };
  return next;
}

export const canAsk = (s: GoFishState, p: number) => s.hands.some((h, q) => q !== p && h.length > 0);

export const rules = defineRules<GoFishState, GoFishAction, Record<string, never>>({
  id: "gofish",
  name: "ゴーフィッシュ",
  category: "classic",
  description: "ほかの人に「この数ある？」と聞いてカードをもらい、同じ数を4枚あつめる。そろえた組の多い人の勝ち",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS}。最初に5枚ずつ配ります（2人なら7枚）。`,
    "自分の番に、聞く人と、自分の手札にある数を選んで「○ある？」と聞きます。",
    "持っていたら、その数のカードを全部もらえて、もう1回聞けます。持っていなければ山から1枚ひきます。引いたのが聞いた数なら、もう1回。",
    "同じ数が4枚そろったら1組。全部の組がそろったら終わりで、組の多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const pile = shuffledIds(RANKS * 4, seededRandom(seed));
    const n = base.players === 2 ? 7 : 5;
    const hands = Array.from({ length: base.players }, () => pile.splice(pile.length - n, n));
    const books: number[][] = Array.from({ length: base.players }, () => []);
    hands.forEach((h, p) => ([hands[p], books[p]] = collect(h, books[p])));
    return settle({ ...base, pile, hands, books, turn: 0, last: null, asks: [] });
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "ask" || !Number.isInteger(a.target) || !Number.isInteger(a.rank)) return { ok: false, reason: "その操作はできません" };
    if (a.target === player || !(a.target >= 0 && a.target < s.players) || s.hands[a.target].length === 0) return { ok: false, reason: "その人には聞けません" };
    if (!s.hands[player].some((c) => rankOf(c) === a.rank)) return { ok: false, reason: "自分の手札にある数を聞いてね" };
    const hands = s.hands.map((h) => [...h]);
    const pile = [...s.pile];
    const got = hands[a.target].filter((c) => rankOf(c) === a.rank);
    hands[a.target] = hands[a.target].filter((c) => rankOf(c) !== a.rank);
    let again = got.length > 0;
    let drew = false;
    hands[player].push(...got);
    if (!got.length && pile.length) {
      const c = pile.pop()!;
      hands[player].push(c);
      drew = true;
      again = rankOf(c) === a.rank;
    }
    const books = s.books.map((b) => [...b]);
    [hands[player], books[player]] = collect(hands[player], books[player]);
    const next: GoFishState = {
      ...s,
      hands,
      pile,
      books,
      turn: again ? player : nextSeat(s, player),
      last: { seat: player, target: a.target, rank: a.rank, got: got.length, drew, again },
      asks: [...s.asks.slice(-12), { seat: player, rank: a.rank }],
    };
    return { ok: true, state: settle(next) };
  }),
  // 山と、ほかの人の手札は隠す
  view: (s, seat) => ({ ...s, pile: hideAll(s.pile, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) => (isOver(s) ? rankResult(bookCount(s), (i) => labelOf(s.names, i), "組", "そろえた組の数") : null),
  // CPU：ほかの人が前に聞いた数（その人が持っている）を聞く。なければ、自分が多く持っている数
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const mine = [...new Set(s.hands[p].map(rankOf))];
    const known = [...s.asks].reverse().find((x) => x.seat !== p && mine.includes(x.rank) && s.hands[x.seat].length > 0);
    if (known && rand() < 0.75) return { type: "ask", target: known.seat, rank: known.rank };
    const rank = pickBest(mine, (r) => s.hands[p].filter((c) => rankOf(c) === r).length, rand);
    const targets = s.hands.map((h, q) => (q !== p && h.length ? q : -1)).filter((q) => q >= 0);
    return { type: "ask", target: pick(targets, rand), rank };
  },
});
