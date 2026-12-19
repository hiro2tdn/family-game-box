import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { mixSeed, seededRandom } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";
import { HIDDEN, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * ババ抜き：トランプ52枚＋ジョーカー1枚を全部配る。同じ数の2枚は捨てる。
 * 自分の番に、前の人（自分の前の番の人）の手札から裏のまま1枚引き、そろったら捨てる。
 * 手札がなくなった順に上がり。最後にジョーカーを持っていた人の負け
 */
export const RANKS = 13;
export const JOKER = 52;
export const isJoker = (id: number) => id === JOKER;
export const card = (id: number) => cardOf(id, RANKS);
export const rankOf = (id: number) => (isJoker(id) ? 0 : card(id).rank);

export interface BabaState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 手札（並びはばらばら。引く人には裏のままこの並びで見える） */
  hands: number[][];
  turn: number;
  /** 上がった順 */
  done: number[];
  /** 引いた回数 */
  draws: number;
  over: boolean;
  last: { seat: number; from: number; id: number; pair: number | null } | null;
}
export type BabaAction = { type: "draw"; at: number };

/** 手札から同じ数の2枚を捨てたもの（ジョーカーは残る） */
export function dropPairs(hand: readonly number[]): number[] {
  const out: number[] = [];
  for (const id of hand) {
    const k = isJoker(id) ? -1 : out.findIndex((x) => !isJoker(x) && rankOf(x) === rankOf(id));
    if (k >= 0) out.splice(k, 1);
    else out.push(id);
  }
  return out;
}

/** まだ上がっていない人 */
export const activeOf = (s: Pick<BabaState, "players" | "done">) => Array.from({ length: s.players }, (_, i) => i).filter((i) => !s.done.includes(i));
const stepActive = (s: Pick<BabaState, "players" | "done">, seat: number, dir: 1 | -1) => {
  for (let k = 1; k <= s.players; k++) {
    const p = (seat + dir * k + s.players * 2) % s.players;
    if (!s.done.includes(p)) return p;
  }
  return seat;
};
/** 引かれる人（自分の前の番の、まだ上がっていない人） */
export const fromOf = (s: BabaState, seat: number) => stepActive(s, seat, -1);

export const rules = defineRules<BabaState, BabaAction, Record<string, never>>({
  id: "babanuki",
  name: "ババ抜き",
  category: "classic",
  description: "前の人の手札から1枚引いて、同じ数がそろったら捨てる。最後にジョーカーを持っていた人の負け",
  howToPlay: [
    "トランプ52枚とジョーカー1枚を全部配ります。同じ数の2枚は、はじめに自動で捨てます。",
    "自分の番には、前の番の人の手札から、裏のまま1枚選んで引きます。同じ数がそろったら自動で捨てます。",
    "手札がなくなったら上がり。上がった順に順位が決まります。",
    "最後までジョーカーを持っていた人の負けです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(53, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => dropPairs(deck.filter((_, i) => i % base.players === p)));
    const s: BabaState = { ...base, seed, hands, turn: 0, done: [], draws: 0, over: false, last: null };
    // 配ったときに手札がなくなった人は、もう上がり
    const done = activeOf(s).filter((p) => hands[p].length === 0);
    const started = { ...s, done };
    const over = activeOf(started).length <= 1;
    return { ...started, over, turn: over ? 0 : done.includes(0) ? stepActive(started, 0, 1) : 0 };
  },
  ...turnRules(
    (s) => s.over,
    (s, a, player) => {
      const from = fromOf(s, player);
      const theirs = s.hands[from];
      if (a?.type !== "draw" || !Number.isInteger(a.at) || a.at < 0 || a.at >= theirs.length) return { ok: false, reason: "引くカードを選んでね" };
      const id = theirs[a.at];
      const rand = seededRandom(mixSeed(s.seed, s.draws + 1));
      const before = s.hands[player];
      const match = isJoker(id) ? undefined : before.find((x) => !isJoker(x) && rankOf(x) === rankOf(id));
      const mine = match !== undefined ? before.filter((x) => x !== match) : (() => {
        // 引いたカードは手札のどこかに入る（引かれる側の並びで、どれが何か分からないように）
        const next = [...before];
        next.splice(Math.floor(rand() * (next.length + 1)), 0, id);
        return next;
      })();
      const hands = s.hands.map((h, i) => (i === player ? mine : i === from ? h.filter((_, k) => k !== a.at) : h));
      const done = [...s.done];
      for (const p of [from, player]) if (!done.includes(p) && hands[p].length === 0) done.push(p);
      const next: BabaState = { ...s, hands, done, draws: s.draws + 1, last: { seat: player, from, id, pair: match ?? null } };
      const over = activeOf(next).length <= 1;
      return { ok: true, state: { ...next, over, turn: over ? s.turn : stepActive(next, player, 1) } };
    },
  ),
  // ほかの人の手札は隠す。引いたカードは、引いた人と引かれた人にだけ見える
  view: (s, seat) => ({
    ...hideSeed(s),
    hands: hideHands(s.hands, seat, HIDDEN),
    last: s.last && seat !== s.last.seat && seat !== s.last.from ? { ...s.last, id: HIDDEN } : s.last,
  }),
  getResult: (s): GameResult | null => {
    if (!s.over) return null;
    const order = [...s.done, ...activeOf(s)];
    const loser = activeOf(s)[0];
    return {
      winner: order[0],
      reason: loser === undefined ? "上がった順" : `${labelOf(s.names, loser)}がジョーカーを持っていました`,
      details: order.map((i, k) => `${k + 1}位　${labelOf(s.names, i)}${i === loser ? "　ジョーカー" : ""}`),
    };
  },
  // CPU：でたらめに1枚（引いた回数も混ぜて、毎回ちがう場所を選ぶ）
  cpuAction: (s, p, seed) => ({ type: "draw", at: Math.floor(seededRandom(mixSeed(seed, s.draws))() * s.hands[fromOf(s, p)].length) }),
});
