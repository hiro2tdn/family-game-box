import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands } from "../../platform/kit/hide";

/**
 * ダウト：トランプ52枚を全部配る。1、2、3 … 13、1 … の順に、その数だと言ってカードを裏向きで出す（うそでもよい）。
 * ほかのみんなは「ダウト！」か「パス」を同時に選ぶ。ダウトが当たれば出した人が、外れればダウトと言った人が、場のカードを全部引き取る。
 * 手札を先になくした人の勝ち
 */
export const RANKS = 13;
export const card = (id: number) => cardOf(id, RANKS);
/** 長くなりすぎないよう、1人この回数出したらおわり（手札の少ない人の勝ち） */
export const MAX_PLAYS = 20;
export const rankOf = (id: number) => card(id).rank;

export interface CheatState extends PartyBase {
  hands: number[][];
  pile: number[];
  /** 今出す数 */
  want: number;
  turn: number;
  /** 裏向きで出たカードと、言った数。ほかの人の答え（null はまだ、true はダウト、false はパス） */
  claim: { seat: number; ids: number[]; rank: number; calls: (boolean | null)[] } | null;
  winner: number;
  plays: number;
  last: { seat: number; caller: number; lie: boolean; ids: number[]; rank: number; taker: number } | null;
}
export type CheatAction = { type: "play"; ids: number[] } | { type: "doubt" } | { type: "pass" };

const wrap = (n: number) => ((((n - 1) % RANKS) + RANKS) % RANKS) + 1;
/** 答える人（出した人のほか、まだ答えていない人） */
export const actorsOf = (s: CheatState): number[] => {
  if (s.winner >= 0) return [];
  if (!s.claim) return [s.turn];
  return s.claim.calls.map((c, i) => (c === null && i !== s.claim!.seat ? i : -1)).filter((i) => i >= 0);
};

export const rules = defineRules<CheatState, CheatAction, Record<string, never>>({
  id: "cheat",
  name: "ダウト",
  category: "classic",
  description: "1から順に数を言って、カードを裏向きで出す。うそでもいいけど、ダウトされたら場のカードを全部引き取り。手札を先になくした人の勝ち",
  howToPlay: [
    "トランプ52枚を全部配ります。",
    `自分の番に、言う数のカードを1〜4枚、裏向きで出します。言う数は 1、2、3 … ${RANKS}、1 … の順に決まっています。持っていなければ、違う数を出してもかまいません（うそ）。`,
    "ほかのみんなは「ダウト！」か「パス」を同時に選びます。",
    "ダウトがあれば表にして、1枚でも違う数があれば出した人が、全部本当ならダウトと言った人が、場のカードを全部引き取ります（何人もダウトと言ったら、出した人の次の席に近い人）。",
    "次は、出した人の次の席の人の番です。手札を先に全部出した人の勝ち（最後のカードがうそとばれたら、引き取って続きます）。",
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
      if (a?.type !== "play" || !Array.isArray(a.ids) || a.ids.length < 1 || a.ids.length > 4 || new Set(a.ids).size !== a.ids.length || !a.ids.every((id) => s.hands[player].includes(id))) {
        return { ok: false, reason: "1〜4枚選んでね" };
      }
      const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => !a.ids.includes(x)) : h));
      const calls = Array.from({ length: s.players }, () => null);
      return { ok: true, state: { ...s, hands, pile: [...s.pile, ...a.ids], claim: { seat: player, ids: a.ids, rank: s.want, calls } } };
    }
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    if (a?.type !== "doubt" && a?.type !== "pass") return { ok: false, reason: "その操作はできません" };
    const c = { ...s.claim, calls: s.claim.calls.map((x, i) => (i === player ? a.type === "doubt" : x)) };
    // まだ答えていない人がいれば待つ
    if (c.calls.some((x, i) => x === null && i !== c.seat)) return { ok: true, state: { ...s, claim: c } };
    // ダウトと言った人のうち、出した人の次の席に一番近い人
    let caller = -1;
    for (let k = 1; k < s.players && caller < 0; k++) if (c.calls[(c.seat + k) % s.players]) caller = (c.seat + k) % s.players;
    const lie = c.ids.some((id) => rankOf(id) !== c.rank);
    const taker = caller >= 0 ? (lie ? c.seat : caller) : -1;
    const hands = s.hands.map((h, i) => (i === taker ? [...h, ...s.pile] : h));
    const pile = taker >= 0 ? [] : s.pile;
    const plays = s.plays + 1;
    // 時間切れは、手札が一番少ない人（同じなら先の席）を「勝ち」の印にして、順位は手札の数で決める
    const fewest = hands.reduce((b, h, i) => (h.length < hands[b].length ? i : b), 0);
    const winner = hands[c.seat].length === 0 ? c.seat : plays >= MAX_PLAYS * s.players ? fewest : -1;
    return {
      ok: true,
      state: { ...s, hands, pile, claim: null, want: wrap(c.rank + 1), turn: nextSeat(s, c.seat), winner, plays, last: { seat: c.seat, caller, lie, ids: c.ids, rank: c.rank, taker } },
    };
  },
  getTurn: (s) => (s.winner >= 0 ? -1 : s.claim ? -1 : s.turn),
  // ほかの人の手札、場のカード、裏向きで出たカードは隠す（出した人には見える）。ダウトがなかったカードは、出した人にだけ見える。
  // ほかの人がダウトかパスかは、みんなが答えるまで隠す（答えたことだけわかる）
  view: (s, seat) => ({
    ...s,
    hands: hideHands(s.hands, seat, HIDDEN),
    pile: hideAll(s.pile, HIDDEN),
    claim: s.claim && {
      ...s.claim,
      ids: s.claim.seat === seat ? s.claim.ids : hideAll(s.claim.ids, HIDDEN),
      calls: s.claim.calls.map((x, i) => (x === null || i === seat ? x : false)),
    },
    last: s.last && s.last.caller < 0 && s.last.seat !== seat ? { ...s.last, ids: hideAll(s.last.ids, HIDDEN) } : s.last,
  }),
  getActors: actorsOf,
  getResult: (s) =>
    s.winner >= 0
      ? rankResult(s.hands.map((h) => h.length), (i) => labelOf(s.names, i), "枚", s.hands.some((h) => h.length === 0) ? "手札がなくなりました" : "時間切れ。残った手札の数", true)
      : null,
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.claim) {
      // 自分の持っている分とあわせて5枚以上なら、ぜったいうそ。最後の1枚もあやしい
      const mine = s.hands[p].filter((id) => rankOf(id) === s.claim!.rank).length;
      const sure = mine + s.claim.ids.length > 4;
      const finishing = s.hands[s.claim.seat].length === 0;
      return sure || (finishing && rand() < 0.8) || rand() < 0.08 + 0.05 * s.claim.ids.length ? { type: "doubt" } : { type: "pass" };
    }
    const real = s.hands[p].filter((id) => rankOf(id) === s.want);
    if (real.length) return { type: "play", ids: real };
    // うそ：次に出す数から遠いカードを1枚
    const far = (id: number) => (rankOf(id) - s.want + RANKS) % RANKS;
    return { type: "play", ids: [pickBest(s.hands[p], (id) => far(id), rand)] };
  },
});
