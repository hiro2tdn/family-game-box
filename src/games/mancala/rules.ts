import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * たねまきリング：みんなの穴が輪になってならぶ。自分の穴のたねを全部とって、次の穴から1つずつまく。
 * 席ごとに 穴4つ＋自分の倉 が順にならび、輪になっている（ほかの人の倉はとばす）
 */
export const PITS = 4;
export const SEEDS = 4;
/** 長くなりすぎないよう、この手数でおわり */
export const MAX_MOVES = 160;
const SPAN = PITS + 1;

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
  // 次の人の穴が空っぽか、手数の上限ならおわり。穴にのこったたねは、それぞれの倉へ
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
  name: "たねまきリング",
  category: "board",
  description: "自分の穴のたねを1つずつまいていく、輪になったたねまき。倉にたくさんためた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `みんなの穴（1人${PITS}つ）と倉が、輪になってならんでいます。たねは上の行から下の行へ、いちばん下の次はいちばん上へと進みます。`,
    "自分の番に、自分の穴を1つえらぶと、たねを全部とって、次の穴から1つずつまきます。自分の倉には入れますが、ほかの人の倉はとばします。",
    "最後のたねが自分の倉に入ったら、もう1回できます。",
    "最後のたねで、ほかの人の穴が 2つか3つ になったら、その穴のたねをもらえます（その前の穴も 2つか3つ なら、つづけてもらえます）。",
    "番の人の穴がからっぽになったらおわり。穴にのこったたねは持ち主の倉へ。倉のたねがいちばん多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const cells = Array.from({ length: base.players * SPAN }, (_, i) => (isStore(i) ? 0 : SEEDS));
    return { ...base, cells, turn: 0, moves: 0, last: null, over: false };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "sow" || !Number.isInteger(a.pit) || a.pit < 0 || a.pit >= PITS) return { ok: false, reason: "その操作はできません" };
    if (s.cells[player * SPAN + a.pit] === 0) return { ok: false, reason: "からっぽの穴はえらべません" };
    return { ok: true, state: sow(s, player, a.pit) };
  },
  getTurn: (s) => (s.over ? -1 : s.turn),
  getResult: (s) => (s.over ? rankResult(storesOf(s), (i) => labelOf(s.names, i), "こ", "倉のたねの数") : null),
  // CPU：倉にふえる数＋もう1回を重く見る
  cpuAction: (s, p, seed) => {
    const moves = Array.from({ length: PITS }, (_, pit) => pit).filter((pit) => s.cells[p * SPAN + pit] > 0);
    const pit = pickBest(moves, (pit) => {
      const n = sow(s, p, pit);
      return n.cells[storeOf(p)] - s.cells[storeOf(p)] + (n.last?.again ? 3 : 0);
    }, seededRandom(seed));
    return { type: "sow", pit };
  },
});
