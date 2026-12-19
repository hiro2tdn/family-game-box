import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds, SUITS } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * ハーツ：トランプで、順番に1枚ずつ出して、一番強いカードを出した人がその回（トリック）を取る。
 * 取ったカードのハート（このゲームでは ✿）は1枚1点、♣の12（スペードのクイーンの代わり）は13点。点の少ない人の勝ち。
 * 配るたびに、3枚を隣（左・右・向かい）に渡してから始める。だれかの合計が END_SCORE 点以上になったら終わり
 */
export const RANKS = 13;
/** だれかの合計点がこの点以上になったら、その配りで終わり */
export const END_SCORE = 100;
export const PASS = 3;
/** 点になるマーク（ハート） */
export const HEART = 2;
/** 13点のカード（♣の12） */
export const QUEEN = 3 * RANKS + 11;
/** 最初に出すカード（★の2） */
export const FIRST = 1;
/** 3人のときに抜くカード（●の2） */
export const DROPPED = RANKS + 1;
export const card = (id: number) => cardOf(id, RANKS);
/** 強さ（1 が一番強い） */
export const powerOf = (id: number) => (card(id).rank === 1 ? 14 : card(id).rank);
export const pointsOf = (id: number) => (id === QUEEN ? 13 : card(id).suit === HEART ? 1 : 0);
export const TOTAL = RANKS + 13;

export interface TricksState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 何回目の配りか（0 から） */
  hand: number;
  hands: number[][];
  /** 渡すカード（null はまだ。渡しがない回や渡し終わったら null の並びではなく passing が false） */
  passing: boolean;
  picks: (number[] | null)[];
  /** 今の回に出たカード（出した順） */
  table: { seat: number; id: number }[];
  turn: number;
  /** この配りで取ったカードの点 */
  taken: number[];
  /** これまでの合計点 */
  score: number[];
  hearts: boolean;
  /** この配りの最初の回か */
  first: boolean;
  prev: { cards: { seat: number; id: number }[]; winner: number } | null;
  /** 前の配りの結果（ムーンを撃った人がいれば moon） */
  lastHand: { points: number[]; moon: number } | null;
  over: boolean;
}
export type TricksAction = { type: "play"; id: number } | { type: "pass"; ids: number[] };

/** 渡す先（何席先か。0 は渡さない）：4人は 左・右・向かい・なし、3人は 左・右・なし のくり返し */
export const passShift = (players: number, hand: number) => (players === 4 ? [1, 3, 2, 0][hand % 4] : [1, 2, 0][hand % 3]);
export const passWord = (players: number, hand: number) => ({ 0: "渡しなし", 1: "左の人へ", 2: players === 4 ? "向かいの人へ" : "右の人へ", 3: "右の人へ" })[passShift(players, hand)];

function deal(s: Omit<TricksState, "hands" | "turn" | "picks" | "passing">): TricksState {
  const deck = shuffledIds(RANKS * 4, seededRandom(mixSeed(s.seed, s.hand))).filter((id) => s.players === 4 || id !== DROPPED);
  const n = deck.length / s.players;
  const hands = Array.from({ length: s.players }, (_, p) => deck.slice(p * n, (p + 1) * n));
  const passing = passShift(s.players, s.hand) !== 0;
  return { ...s, hands, picks: Array(s.players).fill(null), passing, turn: hands.findIndex((h) => h.includes(FIRST)) };
}

/** 出せるカード：最初のマークがあれば、そのマークだけ。最初に出すときは、ハートが出るまでハートは出せない（ハートしかなければ出せる）。
 * この配りの最初の回は ★の2 から始め、点のカードは出せない（ほかに出せるカードがなければ出せる） */
export function playable(s: TricksState, p: number): number[] {
  const hand = s.hands[p];
  if (s.first && s.table.length === 0) return hand.includes(FIRST) ? [FIRST] : hand;
  let out = hand;
  if (s.table.length === 0) {
    const safe = hand.filter((id) => card(id).suit !== HEART);
    if (!s.hearts && safe.length) out = safe;
  } else {
    const suit = card(s.table[0].id).suit;
    const follow = hand.filter((id) => card(id).suit === suit);
    if (follow.length) out = follow;
  }
  if (s.first) {
    const clean = out.filter((id) => pointsOf(id) === 0);
    if (clean.length) out = clean;
  }
  return out;
}

/** その回で勝つカードを出した人（最初のマークで一番強いカード） */
export function winnerOf(table: { seat: number; id: number }[]): number {
  const lead = card(table[0].id).suit;
  const power = (id: number) => (card(id).suit === lead ? powerOf(id) : 0);
  return table.reduce((best, x) => (power(x.id) > power(best.id) ? x : best)).seat;
}

export const actorsOf = (s: TricksState): number[] => {
  if (s.over) return [];
  if (s.passing) return s.picks.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);
  return [s.turn];
};

export const rules = defineRules<TricksState, TricksAction, Record<string, never>>({
  id: "tricks",
  name: "ハーツ",
  category: "classic",
  description: "順番に1枚ずつ出して、強いカードを出した人がその回のカードを取る。ハートや♣の12を取らないようにして、点の少ない人の勝ち",
  howToPlay: [
    "トランプ52枚を全部配ります（3人のときは ●の2 を抜きます）。このゲームでは ✿ がハートです。",
    `配ったら、みんな同時に好きなカードを${PASS}枚選んで渡します（1回目は左、2回目は右、3回目は4人なら向かい・3人なら渡しなし、4人の4回目は渡しなし。これをくり返します）。`,
    "★の2を持っている人から始めます。1回ごとに、みんなが1枚ずつ出します。最初に出たマークがあれば、それを出します（なければ何でも）。",
    "最初に出たマークで一番強いカード（2 が一番弱く、13、そして 1 が一番強い）を出した人が、その回のカードを全部取り、次の最初に出します。",
    `取ったカードの点：ハート（✿）1枚1点、${SUITS[3].mark}の12 は13点。ハートは、ほかのマークを出せないときにハートが出るまで、最初には出せません。配った最初の回には、点のカードは出せません。`,
    `ムーン：1人で点のカード（${TOTAL}点分）を全部取ったら、その人は0点で、ほかのみんなが${TOTAL}点ずつ。`,
    `だれかの合計が${END_SCORE}点以上になったら終わり。合計点の一番少ない人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    return deal({ ...base, seed, hand: 0, table: [], taken: Array(base.players).fill(0), score: Array(base.players).fill(0), hearts: false, first: true, prev: null, lastHand: null, over: false });
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    if (s.passing) {
      if (a?.type !== "pass" || !Array.isArray(a.ids) || a.ids.length !== PASS || new Set(a.ids).size !== PASS || !a.ids.every((id) => s.hands[player].includes(id))) {
        return { ok: false, reason: `渡すカードを${PASS}枚選んでね` };
      }
      const picks = s.picks.map((x, i) => (i === player ? a.ids : x));
      if (picks.some((x) => x === null)) return { ok: true, state: { ...s, picks } };
      // みんな選んだら、いっせいに渡す
      const shift = passShift(s.players, s.hand);
      const hands = s.hands.map((h, i) => {
        const from = (i - shift + s.players) % s.players;
        return [...h.filter((id) => !picks[i]!.includes(id)), ...picks[from]!];
      });
      return { ok: true, state: { ...s, hands, picks, passing: false, turn: hands.findIndex((h) => h.includes(FIRST)) } };
    }
    if (a?.type !== "play" || !playable(s, player).includes(a.id)) return { ok: false, reason: "そのカードは出せません" };
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => x !== a.id) : h));
    const table = [...s.table, { seat: player, id: a.id }];
    const hearts = s.hearts || card(a.id).suit === HEART;
    if (table.length < s.players) return { ok: true, state: { ...s, hands, table, hearts, turn: nextSeat(s, player) } };
    const w = winnerOf(table);
    const taken = s.taken.map((x, i) => (i === w ? x + table.reduce((t, c) => t + pointsOf(c.id), 0) : x));
    const next: TricksState = { ...s, hands, table: [], hearts, first: false, turn: w, taken, prev: { cards: table, winner: w } };
    if (hands[0].length) return { ok: true, state: next };
    // 配った分を全部出したら、点を足して次の配り（最後なら終わり）
    const moon = taken.indexOf(TOTAL);
    const points = moon >= 0 ? taken.map((_, i) => (i === moon ? 0 : TOTAL)) : taken;
    const score = s.score.map((x, i) => x + points[i]);
    const lastHand = { points, moon };
    if (score.some((x) => x >= END_SCORE)) return { ok: true, state: { ...next, score, lastHand, over: true } };
    return {
      ok: true,
      state: deal({ ...next, hand: s.hand + 1, score, lastHand, taken: Array(s.players).fill(0), hearts: false, first: true, prev: null }),
    };
  },
  getTurn: (s) => (s.over || s.passing ? -1 : s.turn),
  getActors: actorsOf,
  // ほかの人の手札と、渡すために選んだカードは隠す
  view: (s, seat) => ({
    ...hideSeed(s),
    hands: hideHands(s.hands, seat, HIDDEN),
    picks: s.picks.map((p, i) => (p === null || i === seat ? p : hideAll(p, HIDDEN))),
  }),
  getResult: (s) => (s.over ? rankResult(s.score, (i) => labelOf(s.names, i), "点", `だれかが${END_SCORE}点になるまでの合計点（少ない人の勝ち）`, true) : null),
  // CPU：渡すのは点の高いカードと強いカード。出すときは、勝てないなら一番強いカード（点を押しつける）、勝つしかないなら一番弱いカード
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.passing) {
      const order = [...s.hands[p]].sort((a, b) => pointsOf(b) * 20 + powerOf(b) - (pointsOf(a) * 20 + powerOf(a)) || a - b);
      return { type: "pass", ids: order.slice(0, PASS) };
    }
    const options = playable(s, p);
    if (s.table.length === 0) return { type: "play", id: pickBest(options, (id) => -powerOf(id) - pointsOf(id) * 5, rand) };
    const loses = options.filter((id) => winnerOf([...s.table, { seat: p, id }]) !== p);
    if (loses.length) return { type: "play", id: pickBest(loses, (id) => pointsOf(id) * 20 + powerOf(id), rand) };
    return { type: "play", id: pickBest(options, (id) => -powerOf(id) - pointsOf(id) * 5, rand) };
  },
});
