import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ならべてカード：7 から外へ、となりの数のカードをならべていく。手札を先になくした人の勝ち。
 * 出せるのに出さない「パス」は3回まで
 */
export const RANKS = 13;
export const PASSES = 3;
export const card = (id: number) => cardOf(id, RANKS);

export interface SevensState extends PartyBase {
  hands: number[][];
  /** マークごとに、ならんでいるはしの数 [小さいほう, 大きいほう] */
  rows: [number, number][];
  passes: number[];
  turn: number;
  /** 先に手札をなくした人（いなければ -1） */
  winner: number;
  last: { seat: number; id: number | null } | null;
}
export type SevensAction = { type: "play"; id: number } | { type: "pass" };

export function canPlace(rows: [number, number][], id: number): boolean {
  const c = card(id);
  const [lo, hi] = rows[c.suit];
  return c.rank === lo - 1 || c.rank === hi + 1;
}
export const playableOf = (s: SevensState, p: number) => s.hands[p].filter((id) => canPlace(s.rows, id));

export const rules = defineRules<SevensState, SevensAction, Record<string, never>>({
  id: "sevens",
  name: "ならべてカード",
  category: "cards",
  description: "7 から外へ、となりの数のカードを順番にならべていく。手札を先になくした人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "カードは4マーク × 1〜13 の52枚。7はさいしょから場にならんでいて、のこりを全部配ります。",
    "自分の番に、場のならびのとなり（たとえば 6 か 8）になるカードを1枚出します。出せるカードは光ります。",
    `出せるカードがないときはパス。出せるのに出さないパスは${PASSES}回までできます。ほかの人が出したいカードをとめておけます。`,
    "手札を先にぜんぶ出した人の勝ち。ほかの人は、のこった枚数で順位が決まります。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(RANKS * 4, seededRandom(seed)).filter((id) => card(id).rank !== 7);
    const hands = Array.from({ length: base.players }, (_, p) => deck.filter((_c, i) => i % base.players === p));
    return { ...base, hands, rows: [0, 1, 2, 3].map(() => [7, 7] as [number, number]), passes: Array(base.players).fill(PASSES), turn: 0, winner: -1, last: null };
  },
  applyAction: (s, a, player) => {
    if (s.winner >= 0) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    const options = playableOf(s, player);
    if (a?.type === "pass") {
      if (options.length && s.passes[player] <= 0) return { ok: false, reason: "もうパスできません" };
      return {
        ok: true,
        state: { ...s, passes: s.passes.map((x, i) => (i === player && options.length ? x - 1 : x)), turn: nextSeat(s, player), last: { seat: player, id: null } },
      };
    }
    if (a?.type !== "play" || !options.includes(a.id)) return { ok: false, reason: "そのカードは出せません" };
    const c = card(a.id);
    const rows = s.rows.map((r, i) => (i === c.suit ? ([Math.min(r[0], c.rank), Math.max(r[1], c.rank)] as [number, number]) : r));
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => x !== a.id) : h));
    return { ok: true, state: { ...s, rows, hands, winner: hands[player].length === 0 ? player : -1, turn: nextSeat(s, player), last: { seat: player, id: a.id } } };
  },
  getTurn: (s) => (s.winner >= 0 ? -1 : s.turn),
  getResult: (s) => (s.winner >= 0 ? rankResult(s.hands.map((h) => h.length), (i) => labelOf(s.names, i), "まい", "のこった手札の数", true) : null),
  // CPU：次のカードを自分が持っている方向を先に出す（ほかの人に道をあけない）
  cpuAction: (s, p, seed) => {
    const options = playableOf(s, p);
    if (!options.length) return { type: "pass" };
    const mine = new Set(s.hands[p]);
    const score = (id: number) => {
      const c = card(id);
      const next = c.rank < 7 ? c.rank - 1 : c.rank + 1;
      const nextId = next >= 1 && next <= RANKS ? c.suit * RANKS + next - 1 : -1;
      return nextId < 0 ? 1 : mine.has(nextId) ? 2 : -1;
    };
    const best = pickBest(options, score, seededRandom(seed));
    if (score(best) < 0 && s.passes[p] > 0 && seededRandom(seed + 1)() < 0.3) return { type: "pass" };
    return { type: "play", id: best };
  },
});
