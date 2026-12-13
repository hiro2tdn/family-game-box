import { DUO_HOWTO, duoBase, duoRules, levelSearch, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * カラハ：穴6つずつと倉1つずつ。自分の穴のたねを全部取って、左回りに1つずつまく（相手の倉は飛ばす）。
 * 最後のたねが自分の倉に入ったらもう1回。自分の空っぽの穴に入って、向かいの相手の穴にたねがあれば、両方とも自分の倉へ。
 * どちらかの穴が全部空になったら終わり（残りはそれぞれの倉へ）。倉のたねが多い人の勝ち
 */
export const PITS = 6;
export const SEEDS = 4;
const SPAN = PITS + 1;

export interface MancalaState extends DuoBase {
  /** cells[席*7 + 0〜5] が穴、cells[席*7 + 6] が倉 */
  cells: number[];
  turn: number;
  moves: number;
  last: { seat: number; from: number; end: number; captured: number; again: boolean } | null;
  over: boolean;
}
export type MancalaAction = { type: "sow"; pit: number };

export const storeOf = (seat: number) => seat * SPAN + PITS;
export const pitOf = (seat: number, i: number) => seat * SPAN + i;
const isStore = (cell: number) => cell % SPAN === PITS;
const ownerOf = (cell: number) => Math.floor(cell / SPAN);
const sideEmpty = (cells: number[], seat: number) => Array.from({ length: PITS }, (_, i) => cells[pitOf(seat, i)]).every((n) => n === 0);
export const storesOf = (s: MancalaState) => [s.cells[storeOf(0)], s.cells[storeOf(1)]];
export const movesOf = (s: MancalaState, seat: number): MancalaAction[] =>
  Array.from({ length: PITS }, (_, pit) => pit).filter((pit) => s.cells[pitOf(seat, pit)] > 0).map((pit) => ({ type: "sow", pit }));

export function sow(s: MancalaState, seat: number, pit: number): MancalaState {
  const cells = [...s.cells];
  const from = pitOf(seat, pit);
  let hand = cells[from];
  cells[from] = 0;
  let pos = from;
  while (hand > 0) {
    pos = (pos + 1) % cells.length;
    if (isStore(pos) && ownerOf(pos) !== seat) continue;
    cells[pos]++;
    hand--;
  }
  const again = pos === storeOf(seat);
  let captured = 0;
  // 自分の空っぽだった穴に入ったら、向かいの穴のたねと一緒に倉へ
  if (!again && !isStore(pos) && ownerOf(pos) === seat && cells[pos] === 1) {
    const opposite = pitOf(1 - seat, PITS - 1 - (pos % SPAN));
    if (cells[opposite] > 0) {
      captured = cells[opposite] + 1;
      cells[storeOf(seat)] += captured;
      cells[opposite] = 0;
      cells[pos] = 0;
    }
  }
  let over = false;
  if (sideEmpty(cells, 0) || sideEmpty(cells, 1)) {
    over = true;
    for (const p of [0, 1])
      for (let i = 0; i < PITS; i++) {
        cells[storeOf(p)] += cells[pitOf(p, i)];
        cells[pitOf(p, i)] = 0;
      }
  }
  return { ...s, cells, moves: s.moves + 1, turn: over ? -1 : again ? seat : 1 - seat, over, last: { seat, from, end: pos, captured, again } };
}

export const rules = defineRules<MancalaState, MancalaAction, Record<string, never>>({
  id: "mancala",
  name: "カラハ",
  ...duoRules(),
  category: "classic",
  description: "穴のたねを全部取って、1つずつまいていく。倉に入ればもう1回。倉のたねが多い人の勝ち",
  howToPlay: [
    `自分の側（下の行）に穴が${PITS}つと、右はしに自分の倉があります。どの穴にも、はじめはたねが${SEEDS}個。`,
    "自分の穴を1つ選ぶと、そのたねを全部取って、右どなりの穴から左回りに1つずつまきます（自分の倉には入れ、相手の倉は飛ばします）。",
    "最後のたねが自分の倉に入ったら、もう1回。",
    "最後のたねが自分の空っぽの穴に入り、向かいの相手の穴にたねがあれば、その両方を自分の倉に入れます。",
    "どちらかの穴が全部空になったら終わり。残ったたねは、それぞれの側の人の倉へ。倉のたねが多い人の勝ちです。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => {
    const cells = Array.from({ length: SPAN * 2 }, (_, c) => (isStore(c) ? 0 : SEEDS));
    return { ...duoBase(names), cells, turn: 0, moves: 0, last: null, over: false };
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type !== "sow" || !Number.isInteger(a.pit) || a.pit < 0 || a.pit >= PITS || s.cells[pitOf(player, a.pit)] <= 0) return { ok: false, reason: "たねのある自分の穴を選んでね" };
    return { ok: true, state: sow(s, player, a.pit) };
  }),
  getResult: (s) => {
    if (!s.over) return null;
    const [a, b] = storesOf(s);
    const details = [0, 1].map((p) => `${labelOf(s.names, p)}　${storesOf(s)[p]}個`);
    return { winner: a === b ? null : a > b ? 0 : 1, reason: "倉のたねの数", details };
  },
  cpuAction: (s, p, seed, level = 1) =>
    levelSearch(s, p, level, seed, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, m) => sow(st, st.turn, m.pit),
      turn: (st) => (st.over ? -1 : st.turn),
      evaluate: (st, me) => {
        const [a, b] = storesOf(st);
        const d = me === 0 ? a - b : b - a;
        return st.over ? d * 100 : d;
      },
      depth: [1, 3, 6],
    }),
});
