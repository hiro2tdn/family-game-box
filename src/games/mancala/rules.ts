import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * 種まきリング：みんなの穴が輪になってならぶ。自分の穴のたねを全部とって、次の穴から1つずつまく。
 * 席ごとに 穴4つ＋自分の倉 が順に並び、輪になっている（ほかの人の倉は飛ばす）
 */
export const PITS = 4;
export const SEEDS = 4;
/** 長くなりすぎないよう、この手数で終わり */
export const MAX_MOVES = 160;
const SPAN = PITS + 1;
/** 先の番の人ほど、最初から倉に入っているたね（人数ごと、番の順に）。まいたたねは後の人の穴へ行くので、後の番の人が有利にならないように */
export const HEAD_START: Record<number, number[]> = { 2: [2, 0], 3: [5, 3, 0], 4: [7, 7, 2, 0] };

export interface MancalaState extends PartyBase {
  /** cells[席*5 + 0〜3] が穴、cells[席*5 + 4] が倉 */
  cells: number[];
  turn: number;
  moves: number;
  last: { seat: number; from: number; end: number; captured: number; again: boolean } | null;
  over: boolean;
}
export type MancalaAction = { type: "sow"; pit: number };

export const ownerOf = (cell: number) => Math.floor(cell / SPAN);
export const isStore = (cell: number) => cell % SPAN === PITS;
export const storeOf = (seat: number) => seat * SPAN + PITS;
const pitsOf = (s: MancalaState, seat: number) => Array.from({ length: PITS }, (_, i) => s.cells[seat * SPAN + i]);

function sow(s: MancalaState, seat: number, pit: number): MancalaState {
  const cells = [...s.cells];
  const from = seat * SPAN + pit;
  let hand = cells[from];
  cells[from] = 0;
  let pos = from;
  while (hand > 0) {
    pos = (pos + 1) % cells.length;
    if (isStore(pos) && ownerOf(pos) !== seat) continue;
    cells[pos]++;
    hand--;
  }
  let captured = 0;
  const again = pos === storeOf(seat);
  // ほかの人の穴が 2 か 3 になったら取る（前の穴も、2 か 3 ならつづけて取る）
  if (!again) {
    let p = pos;
    while (!isStore(p) && ownerOf(p) !== seat && (cells[p] === 2 || cells[p] === 3)) {
      captured += cells[p];
      cells[p] = 0;
      p = (p - 1 + cells.length) % cells.length;
    }
    cells[storeOf(seat)] += captured;
  }
  let next: MancalaState = { ...s, cells, moves: s.moves + 1, turn: again ? seat : nextSeat(s, seat), last: { seat, from, end: pos, captured, again } };
  // 次の人の穴が空っぽか、手数の上限ならおわり。穴に残ったたねは、それぞれの倉へ
  if (pitsOf(next, next.turn).every((n) => n === 0) || next.moves >= MAX_MOVES) {
    const fin = [...cells];
    for (let p = 0; p < s.players; p++) {
      for (let i = 0; i < PITS; i++) {
        fin[storeOf(p)] += fin[p * SPAN + i];
        fin[p * SPAN + i] = 0;
      }
    }
    next = { ...next, cells: fin, over: true };
  }
  return next;
}

export const storesOf = (s: MancalaState) => Array.from({ length: s.players }, (_, p) => s.cells[storeOf(p)]);

export const rules = defineRules<MancalaState, MancalaAction, Record<string, never>>({
  id: "mancala",
  name: "種まきリング",
  category: "board",
  description: "自分の穴のたねを1つずつまいていく、輪になったたねまき。倉にたくさんためた人の勝ち",
  howToPlay: [
    `みんなの穴（1人${PITS}つ）と倉が、輪になってならんでいます。たねは上の行から下の行へ、一番下の次は一番上へと進みます。`,
    "自分の番に、自分の穴を1つ選ぶと、たねを全部とって、次の穴から1つずつまきます。自分の倉には入れますが、ほかの人の倉は飛ばします。",
    "最後のたねが自分の倉に入ったら、もう1回できます。",
    "最後のたねで、ほかの人の穴が 2つか3つ になったら、その穴のたねをもらえます（その前の穴も 2つか3つ なら、続けてもらえます）。",
    "番の人の穴がからっぽになったらおわり。穴に残ったたねは持ち主の倉へ。倉のたねが一番多い人の勝ちです。",
    "まいたたねは後の番の人の穴へ行くので、先の番の人ほど、最初から倉にたねが入っています。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const cells = Array.from({ length: base.players * SPAN }, (_, i) => (isStore(i) ? HEAD_START[base.players][ownerOf(i)] : SEEDS));
    return { ...base, cells, turn: 0, moves: 0, last: null, over: false };
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type !== "sow" || !Number.isInteger(a.pit) || a.pit < 0 || a.pit >= PITS) return { ok: false, reason: "その操作はできません" };
    if (s.cells[player * SPAN + a.pit] === 0) return { ok: false, reason: "からっぽの穴は選べません" };
    return { ok: true, state: sow(s, player, a.pit) };
  }),
  getResult: (s) => (s.over ? rankResult(storesOf(s), (i) => labelOf(s.names, i), "個", "倉のたねの数") : null),
  // CPU：倉に増える数＋もう1回を重く見る
  cpuAction: (s, p, seed) => {
    const moves = Array.from({ length: PITS }, (_, pit) => pit).filter((pit) => s.cells[p * SPAN + pit] > 0);
    const pit = pickBest(moves, (pit) => {
      const n = sow(s, p, pit);
      return n.cells[storeOf(p)] - s.cells[storeOf(p)] + (n.last?.again ? 3 : 0);
    }, seededRandom(seed));
    return { type: "sow", pit };
  },
});
