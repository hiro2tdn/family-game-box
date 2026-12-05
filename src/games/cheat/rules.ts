import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * うそっこ出し：決まった数のカードを、うら向きで出す（うそでもよい）。次の人は「うそ！」か「しんじる」。
 * うそがばれたら出した人が場のカードを全部ひきとり、本当だったら「うそ！」と言った人がひきとる。手札を先になくした人の勝ち
 */
export const RANKS = 10;
export const card = (id: number) => cardOf(id, RANKS);
/** 長くなりすぎないよう、1人この回数出したらおわり（手札の少ない人の勝ち） */
export const MAX_PLAYS = 15;
export const rankOf = (id: number) => card(id).rank;

export interface CheatState extends PartyBase {
  hands: number[][];
  pile: number[];
  /** 今出す数 */
  want: number;
  turn: number;
  /** うら向きで出たカード（次の人がきめるのを待っている） */
  claim: { seat: number; ids: number[] } | null;
  winner: number;
  plays: number;
  last: { seat: number; judge: number; doubt: boolean; lie: boolean; ids: number[]; taker: number } | null;
}
export type CheatAction = { type: "play"; ids: number[] } | { type: "doubt" } | { type: "trust" };

const wrap = (n: number) => ((n - 1) % RANKS) + 1;
export const judgeOf = (s: CheatState) => (s.claim ? nextSeat(s, s.claim.seat) : -1);

export const rules = defineRules<CheatState, CheatAction, Record<string, never>>({
  id: "cheat",
  name: "うそっこ出し",
  category: "cards",
  description: "決まった数のカードを、うら向きで出す。うそでもいいけど、ばれたら場のカードを全部ひきとり。手札を先になくした人の勝ち（3〜4人。足りない席は CPU）",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS}。全部配ります。出す数は 1 からはじまり、1回ごとに1つずつふえます（${RANKS}の次は1）。`,
    "自分の番に、その数のカードを1〜4枚、うら向きで出します。持っていなければ、ちがう数を出してもかまいません（うそ）。",
    "次の人は「うそ！」か「しんじる」をえらびます。「うそ！」なら表にして、1枚でもちがう数があれば出した人が、全部本当なら「うそ！」と言った人が、場のカードを全部ひきとります。",
    "手札を先になくした人の勝ち（最後のカードがうそとばれたら、ひきとって続きます）。",
    `1人${MAX_PLAYS}回ずつ出してもおわらないときは、手札の少ない人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    const deck = shuffledIds(RANKS * 4, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => deck.filter((_c, i) => i % base.players === p));
    return { ...base, hands, pile: [], want: 1, turn: 0, claim: null, winner: -1, plays: 0, last: null };
  },
  applyAction: (s, a, player) => {
    if (s.winner >= 0) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!s.claim) {
      if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
      if (a?.type !== "play" || !Array.isArray(a.ids) || a.ids.length < 1 || a.ids.length > 4 || new Set(a.ids).size !== a.ids.length || !a.ids.every((id) => s.hands[player].includes(id))) {
        return { ok: false, reason: "1〜4まいえらんでね" };
      }
      const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => !a.ids.includes(x)) : h));
      return { ok: true, state: { ...s, hands, pile: [...s.pile, ...a.ids], claim: { seat: player, ids: a.ids } } };
    }
    const judge = judgeOf(s);
    if (player !== judge) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "doubt" && a?.type !== "trust") return { ok: false, reason: "その操作はできません" };
    const c = s.claim;
    const lie = c.ids.some((id) => rankOf(id) !== s.want);
    const doubt = a.type === "doubt";
    const taker = doubt ? (lie ? c.seat : judge) : -1;
    const hands = s.hands.map((h, i) => (i === taker ? [...h, ...s.pile] : h));
    const pile = taker >= 0 ? [] : s.pile;
    const plays = s.plays + 1;
    // 時間切れは、手札がいちばん少ない人（同じなら先の席）を「勝ち」の印にして、順位は手札の数で決める
    const fewest = hands.reduce((b, h, i) => (h.length < hands[b].length ? i : b), 0);
    const winner = hands[c.seat].length === 0 ? c.seat : plays >= MAX_PLAYS * s.players ? fewest : -1;
    return {
      ok: true,
      state: { ...s, hands, pile, claim: null, want: wrap(s.want + 1), turn: judge, winner, plays, last: { seat: c.seat, judge, doubt, lie, ids: c.ids, taker } },
    };
  },
  getTurn: (s) => (s.winner >= 0 ? -1 : s.claim ? judgeOf(s) : s.turn),
  getResult: (s) => (s.winner >= 0 ? rankResult(s.hands.map((h) => h.length), (i) => labelOf(s.names, i), "まい", s.hands.some((h) => h.length === 0) ? "手札がなくなりました" : "時間切れ。のこった手札の数", true) : null),
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.claim) {
      // 自分の持っている分とあわせて5枚以上なら、ぜったいうそ。最後の1枚もあやしい
      const mine = s.hands[p].filter((id) => rankOf(id) === s.want).length;
      const sure = mine + s.claim.ids.length > 4;
      const finishing = s.hands[s.claim.seat].length === 0;
      return sure || (finishing && rand() < 0.8) || rand() < 0.15 + 0.08 * s.claim.ids.length ? { type: "doubt" } : { type: "trust" };
    }
    const real = s.hands[p].filter((id) => rankOf(id) === s.want);
    if (real.length) return { type: "play", ids: real };
    // うそ：次に出す数から遠いカードを1枚
    const far = (id: number) => (rankOf(id) - s.want + RANKS) % RANKS;
    return { type: "play", ids: [pickBest(s.hands[p], (id) => far(id), rand)] };
  },
});
