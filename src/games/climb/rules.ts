import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * かいだん出し：前の人より強い（数が大きい）カードを、同じ枚数で出していく。
 * みんながパスしたら場が流れ、最後に出した人から。手札を先になくした人の勝ち
 */
export const RANKS = 13;
export const HAND = 10;
export const card = (id: number) => cardOf(id, RANKS);
export const rankOf = (id: number) => card(id).rank;

export interface ClimbState extends PartyBase {
  hands: number[][];
  /** 場のいちばん上（なければ null） */
  top: { seat: number; ids: number[] } | null;
  /** 場が流れるまでに、続けてパスした人の数 */
  passCount: number;
  turn: number;
  winner: number;
  last: { seat: number; ids: number[] | null; cleared: boolean } | null;
}
export type ClimbAction = { type: "play"; ids: number[] } | { type: "pass" };

/** 出せるか（同じ数のカードで、場と同じ枚数・場より大きい数） */
export function canPlay(s: ClimbState, p: number, ids: number[]): boolean {
  if (!ids.length || new Set(ids).size !== ids.length || !ids.every((id) => s.hands[p].includes(id))) return false;
  if (!ids.every((id) => rankOf(id) === rankOf(ids[0]))) return false;
  if (!s.top) return true;
  return ids.length === s.top.ids.length && rankOf(ids[0]) > rankOf(s.top.ids[0]);
}

/** 出せる組（数ごと・枚数ごと） */
export function optionsOf(s: ClimbState, p: number): number[][] {
  const out: number[][] = [];
  for (let r = 1; r <= RANKS; r++) {
    const same = s.hands[p].filter((id) => rankOf(id) === r);
    for (let n = 1; n <= same.length; n++) if (canPlay(s, p, same.slice(0, n))) out.push(same.slice(0, n));
  }
  return out;
}

export const rules = defineRules<ClimbState, ClimbAction, Record<string, never>>({
  id: "climb",
  name: "かいだん出し",
  category: "cards",
  description: "前の人より大きい数のカードを、同じ枚数で出していく。みんながパスしたら流れる。手札を先になくした人の勝ち（3〜4人。足りない席は CPU）",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS}。1人${HAND}枚ずつ配ります。数が大きいほど強いカードです。`,
    "場に何もないときは、同じ数のカードを何枚でも（1〜4枚）出せます。",
    "場にカードがあるときは、それと同じ枚数で、もっと大きい数を出します。出せない・出したくないときはパス。",
    "ほかのみんながパスしたら場が流れ、最後に出した人が次を好きに出せます。",
    "手札を先にぜんぶ出した人の勝ち。ほかの人は、のこった枚数で順位が決まります。",
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    const deck = shuffledIds(RANKS * 4, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => deck.slice(p * HAND, (p + 1) * HAND));
    return { ...base, hands, top: null, passCount: 0, turn: 0, winner: -1, last: null };
  },
  applyAction: (s, a, player) => {
    if (s.winner >= 0) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "pass") {
      if (!s.top) return { ok: false, reason: "場にカードがないときは、何か出してね" };
      const passCount = s.passCount + 1;
      // 出した人以外がみんなパスしたら、場が流れて出した人から
      if (passCount >= s.players - 1) {
        return { ok: true, state: { ...s, top: null, passCount: 0, turn: s.top.seat, last: { seat: player, ids: null, cleared: true } } };
      }
      return { ok: true, state: { ...s, passCount, turn: nextSeat(s, player), last: { seat: player, ids: null, cleared: false } } };
    }
    if (a?.type !== "play" || !Array.isArray(a.ids) || !canPlay(s, player, a.ids)) return { ok: false, reason: "そのカードは出せません" };
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => !a.ids.includes(x)) : h));
    return {
      ok: true,
      state: { ...s, hands, top: { seat: player, ids: a.ids }, passCount: 0, turn: nextSeat(s, player), winner: hands[player].length ? -1 : player, last: { seat: player, ids: a.ids, cleared: false } },
    };
  },
  getTurn: (s) => (s.winner >= 0 ? -1 : s.turn),
  getResult: (s) => (s.winner >= 0 ? rankResult(s.hands.map((h) => h.length), (i) => labelOf(s.names, i), "まい", "のこった手札の数", true) : null),
  // CPU：場がなければ、いちばん小さい数をまとめて出す。場があれば、出せるいちばん小さい数（組をくずさない）
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const opts = optionsOf(s, p);
    const groupSize = (id: number) => s.hands[p].filter((x) => rankOf(x) === rankOf(id)).length;
    if (!s.top) return { type: "play", ids: pickBest(opts, (o) => -rankOf(o[0]) * 10 + (o.length === groupSize(o[0]) ? 5 : 0), rand) };
    const ok = opts.filter((o) => o.length === groupSize(o[0]) || rankOf(o[0]) >= 11);
    if (!ok.length) return { type: "pass" };
    return { type: "play", ids: pickBest(ok, (o) => -rankOf(o[0]), rand) };
  },
});
