import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll } from "../../platform/kit/hide";

/**
 * ケーキ分け：親がめくったカードを、人数分の山に分ける。ほかの人から順に山を1つずつ取り、最後に残った山が親のもの。
 * カードの数の合計＋マークごとに一番多く集めた人のボーナス。親は順番に交代
 */
/** 4人で全部配りきれる枚数（4人 × 2回 × 6枚 = 48） */
export const RANKS = 12;
/** マークごとの、一番多く集めた人のボーナス（同じ数なら全員なし） */
export const SUIT_BONUS = 8;
/** 1人が親をする回数 */
export const CUTS_EACH = 2;
export const card = (id: number) => cardOf(id, RANKS);

export interface CakeState extends PartyBase {
  deck: number[];
  /** 今回めくったカード */
  table: number[];
  /** 親 */
  cutter: number;
  /** 分けた山（カードごとの山の番号）。まだ分けていなければ null */
  piles: number[] | null;
  /** 取られた山（山ごとの取った人。-1 はまだ） */
  takenBy: number[];
  /** 次に取る人 */
  turn: number;
  /** 何回目の分け方か */
  cut: number;
  got: number[][];
  last: { cutter: number; table: number[]; piles: number[]; takenBy: number[] } | null;
}
export type CakeAction = { type: "cut"; piles: number[] } | { type: "take"; pile: number };

/** 1回にめくる枚数 */
export const cardsPerCut = (players: number) => players + 2;
export const totalCuts = (players: number) => players * CUTS_EACH;

/** みんなの点（数の合計＋マークのボーナス） */
export function scoresOf(got: number[][]): number[] {
  const scores = got.map((g) => g.reduce((a, id) => a + card(id).rank, 0));
  for (let suit = 0; suit < 4; suit++) {
    const n = got.map((g) => g.filter((id) => card(id).suit === suit).length);
    const top = Math.max(...n);
    const who = n.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0);
    if (top > 0 && who.length === 1) scores[who[0]] += SUIT_BONUS;
  }
  return scores;
}
export const isOver = (s: CakeState) => s.cut >= totalCuts(s.players);
export const pileCards = (s: { table: number[]; piles: number[] | null }, k: number) => s.table.filter((_, i) => s.piles?.[i] === k);

function deal(s: { players: number }, cut: number, deck: number[]): Pick<CakeState, "deck" | "table" | "cutter" | "piles" | "takenBy" | "turn" | "cut"> {
  const n = cardsPerCut(s.players);
  const cutter = cut % s.players;
  return { deck: deck.slice(n), table: deck.slice(0, n), cutter, piles: null, takenBy: Array(s.players).fill(-1), turn: cutter, cut };
}

/** この席から見た、カードを足したときの点の増え方（CPU 用。ボーナスは少し軽く見る） */
function gainOf(got: number[][], seat: number, ids: number[]): number {
  const before = scoresOf(got)[seat];
  const after = scoresOf(got.map((g, i) => (i === seat ? [...g, ...ids] : g)))[seat];
  return ids.reduce((a, id) => a + card(id).rank, 0) + (after - before - ids.reduce((a, id) => a + card(id).rank, 0)) * 0.6;
}

export const rules = defineRules<CakeState, CakeAction, Record<string, never>>({
  id: "cakecut",
  name: "ケーキ分け",
  category: "cards",
  description: "親がカードを人数分の山に分けて、ほかの人から順に取っていく。親は最後の残りもの。損しないように分けるのがコツ",
  howToPlay: [
    "親は順番に交代します。親の番に、カードが人数より2枚多くめくられます。",
    "親はそのカードを人数分の山に分けます（からっぽの山があってもかまいません）。",
    "親の次の人から順に、山を1つずつ取ります。最後に残った山が親のものです。",
    `点はカードの数の合計。さらにマークごとに、一番多く集めた人に +${SUIT_BONUS}点（同じ数なら、なし）。`,
    `みんなが${CUTS_EACH}回ずつ親をしたら終わり。点の一番多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(RANKS * 4, seededRandom(seed));
    return { ...base, got: Array.from({ length: base.players }, () => []), last: null, ...deal(base, 0, deck) };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
    if (!s.piles) {
      if (a?.type !== "cut" || !Array.isArray(a.piles) || a.piles.length !== s.table.length || !a.piles.every((k) => Number.isInteger(k) && k >= 0 && k < s.players)) {
        return { ok: false, reason: "カードを山に分けてね" };
      }
      return { ok: true, state: { ...s, piles: [...a.piles], turn: nextSeat(s, s.cutter) } };
    }
    if (a?.type !== "take" || !Number.isInteger(a.pile) || a.pile < 0 || a.pile >= s.players || s.takenBy[a.pile] >= 0) return { ok: false, reason: "山を選んでね" };
    let takenBy = s.takenBy.map((t, k) => (k === a.pile ? player : t));
    let got = s.got.map((g, i) => (i === player ? [...g, ...pileCards(s, a.pile)] : g));
    const turn = nextSeat(s, player);
    if (turn === s.cutter) {
      // 残りの山は親のもの
      const rest = takenBy.indexOf(-1);
      takenBy = takenBy.map((t, k) => (k === rest ? s.cutter : t));
      got = got.map((g, i) => (i === s.cutter ? [...g, ...pileCards(s, rest)] : g));
      const last = { cutter: s.cutter, table: s.table, piles: s.piles, takenBy };
      const next = { ...s, got, last };
      const cut = s.cut + 1;
      return { ok: true, state: isOver({ ...next, cut }) ? { ...next, cut, piles: null, table: [], takenBy, turn: -1 } : { ...next, ...deal(next, cut, s.deck) } };
    }
    return { ok: true, state: { ...s, takenBy, got, turn } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  // 山（この先に場に出るカード）は隠す
  view: (s) => ({ ...s, deck: hideAll(s.deck, HIDDEN) }),
  getResult: (s) => (isOver(s) ? rankResult(scoresOf(s.got), (i) => labelOf(s.names, i), "点", "みんなが親をしました") : null),
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (!s.piles) {
      // 自分から見た値打ちが、なるべくそろうように分ける（大きいカードから、今一番軽い山へ）
      const order = s.table.map((id, i) => ({ i, v: card(id).rank + rand() })).sort((x, y) => y.v - x.v);
      const sums = Array(s.players).fill(0);
      const piles = Array(s.table.length).fill(0);
      for (const { i } of order) {
        const k = sums.indexOf(Math.min(...sums));
        piles[i] = k;
        sums[k] += gainOf(s.got, p, [s.table[i]]);
      }
      return { type: "cut", piles };
    }
    const open = s.takenBy.map((t, k) => (t < 0 ? k : -1)).filter((k) => k >= 0);
    let best = open[0];
    let bestV = -Infinity;
    for (const k of open) {
      const v = gainOf(s.got, p, pileCards(s, k)) + rand() * 0.5;
      if (v > bestV) {
        bestV = v;
        best = k;
      }
    }
    return { type: "take", pile: best };
  },
});
