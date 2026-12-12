import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * うそっこ出し：決まった数（か、その1つ上・1つ下）を言って、カードを裏向きで出す（うそでもよい）。次の人は「うそ！」か「しんじる」。
 * うそがばれたら出した人が場のカードを全部ひきとり、本当だったら「うそ！」と言った人がひきとる。手札を先になくした人の勝ち
 */
export const RANKS = 7;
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
  /** 裏向きで出たカードと、言った数（次の人が決めるのを待っている） */
  claim: { seat: number; ids: number[]; rank: number } | null;
  winner: number;
  plays: number;
  last: { seat: number; judge: number; doubt: boolean; lie: boolean; ids: number[]; rank: number; taker: number } | null;
}
export type CheatAction = { type: "play"; ids: number[]; rank: number } | { type: "doubt" } | { type: "trust" };

const wrap = (n: number) => ((((n - 1) % RANKS) + RANKS) % RANKS) + 1;
/** 言える数：決まった数と、その1つ下・1つ上（1の下は RANKS） */
export const claimsOf = (want: number) => [wrap(want - 1), want, wrap(want + 1)];
export const judgeOf = (s: CheatState) => (s.claim ? nextSeat(s, s.claim.seat) : -1);

export const rules = defineRules<CheatState, CheatAction, Record<string, never>>({
  id: "cheat",
  name: "うそっこ出し",
  category: "cards",
  description: "決まった数のカードを、裏向きで出す。うそでもいいけど、ばれたら場のカードを全部引き取り。手札を先になくした人の勝ち",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS}。全部配ります。出す数は 1 から始まり、前の人が言った数の次の数になります（${RANKS}の次は1）。`,
    "自分の番に、その数か、1つ下・1つ上の数を選んで言い、そのカードを1〜4枚、裏向きで出します。次の人は、言った数の次の数からです。持っていなければ、違う数を出してもかまいません（うそ）。",
    "次の人は「うそ！」か「しんじる」を選びます。「うそ！」なら表にして、1枚でも違う数があれば出した人が、全部本当なら「うそ！」と言った人が、場のカードを全部ひきとります。",
    "手札を先になくした人の勝ち（最後のカードがうそとばれたら、引き取って続きます）。",
    `1人${MAX_PLAYS}回ずつ出しても終わらないときは、手札の少ない人の勝ちです。`,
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
      if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
      if (a?.type !== "play" || !claimsOf(s.want).includes(a.rank) || !Array.isArray(a.ids) || a.ids.length < 1 || a.ids.length > 4 || new Set(a.ids).size !== a.ids.length || !a.ids.every((id) => s.hands[player].includes(id))) {
        return { ok: false, reason: "1〜4枚えらんでね" };
      }
      const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => !a.ids.includes(x)) : h));
      return { ok: true, state: { ...s, hands, pile: [...s.pile, ...a.ids], claim: { seat: player, ids: a.ids, rank: a.rank } } };
    }
    const judge = judgeOf(s);
    if (player !== judge) return { ok: false, reason: "まだ番ではありません" };
    if (a?.type !== "doubt" && a?.type !== "trust") return { ok: false, reason: "その操作はできません" };
    const c = s.claim;
    const lie = c.ids.some((id) => rankOf(id) !== c.rank);
    const doubt = a.type === "doubt";
    const taker = doubt ? (lie ? c.seat : judge) : -1;
    const hands = s.hands.map((h, i) => (i === taker ? [...h, ...s.pile] : h));
    const pile = taker >= 0 ? [] : s.pile;
    const plays = s.plays + 1;
    // 時間切れは、手札が一番少ない人（同じなら先の席）を「勝ち」の印にして、順位は手札の数で決める
    const fewest = hands.reduce((b, h, i) => (h.length < hands[b].length ? i : b), 0);
    const winner = hands[c.seat].length === 0 ? c.seat : plays >= MAX_PLAYS * s.players ? fewest : -1;
    return {
      ok: true,
      state: { ...s, hands, pile, claim: null, want: wrap(c.rank + 1), turn: judge, winner, plays, last: { seat: c.seat, judge, doubt, lie, ids: c.ids, rank: c.rank, taker } },
    };
  },
  getTurn: (s) => (s.winner >= 0 ? -1 : s.claim ? judgeOf(s) : s.turn),
  getResult: (s) => (s.winner >= 0 ? rankResult(s.hands.map((h) => h.length), (i) => labelOf(s.names, i), "枚", s.hands.some((h) => h.length === 0) ? "手札がなくなりました" : "時間切れ。残った手札の数", true) : null),
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.claim) {
      // 自分の持っている分とあわせて5枚以上なら、ぜったいうそ。最後の1枚もあやしい
      const mine = s.hands[p].filter((id) => rankOf(id) === s.claim!.rank).length;
      const sure = mine + s.claim.ids.length > 4;
      const finishing = s.hands[s.claim.seat].length === 0;
      return sure || (finishing && rand() < 0.8) || rand() < 0.15 + 0.08 * s.claim.ids.length ? { type: "doubt" } : { type: "trust" };
    }
    // 本当のカードが一番多い数を言う
    const rank = pickBest(claimsOf(s.want), (r) => s.hands[p].filter((id) => rankOf(id) === r).length, rand);
    const real = s.hands[p].filter((id) => rankOf(id) === rank);
    if (real.length) return { type: "play", ids: real, rank };
    // うそ：次に出す数から遠いカードを1枚
    const far = (id: number) => (rankOf(id) - s.want + RANKS) % RANKS;
    return { type: "play", ids: [pickBest(s.hands[p], (id) => far(id), rand)], rank: s.want };
  },
});
