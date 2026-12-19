import { pickBest } from "../../platform/kit/cpu";
import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";
import { HIDDEN, hideHands } from "../../platform/kit/hide";

/**
 * 列カード：1〜60 の数字カード。場に4つの列があり、みんな同時に手札から1枚出す。
 * 出したカードは小さい順に、「列の最後のカードより大きくて、一番近い」列の後ろに並ぶ。
 * その列の6枚目になったら、前の5枚を引き取って（失点）、出したカードが新しい列の1枚目になる。
 * どの列の最後よりも小さいカードは、失点が一番少ない列を引き取る。手札を全部出したら終わり、失点が少ない人の勝ち
 */
export const MAX_CARD = 60;
export const ROWS = 4;
/** 6枚目で引き取り */
export const ROW_LEN = 5;
export const HAND = 8;

/** カードの失点（ふつう1、5の倍数2、10の倍数3、ぞろ目5、55は7） */
export const penaltyOf = (v: number): number => (v === 55 ? 7 : v % 11 === 0 ? 5 : v % 10 === 0 ? 3 : v % 5 === 0 ? 2 : 1);
export const rowPenalty = (row: number[]) => row.reduce((a, v) => a + penaltyOf(v), 0);

export interface RowExtra {
  rows: number[][];
  hands: number[][];
  /** 前のラウンドで、それぞれのカードがどうなったか（出した順） */
  moves: { seat: number; card: number; row: number; took: number }[];
}

/** カードを1枚置く。引き取った失点と新しい列を返す */
export function place(rows: number[][], card: number): { rows: number[][]; row: number; took: number } {
  let best = -1;
  rows.forEach((r, i) => {
    const end = r[r.length - 1];
    if (end < card && (best < 0 || end > rows[best][rows[best].length - 1])) best = i;
  });
  if (best < 0) {
    // どの列より小さい：失点が一番少ない列を引き取る
    let low = 0;
    rows.forEach((r, i) => {
      if (rowPenalty(r) < rowPenalty(rows[low])) low = i;
    });
    return { rows: rows.map((r, i) => (i === low ? [card] : r)), row: low, took: rowPenalty(rows[low]) };
  }
  if (rows[best].length >= ROW_LEN) return { rows: rows.map((r, i) => (i === best ? [card] : r)), row: best, took: rowPenalty(rows[best]) };
  return { rows: rows.map((r, i) => (i === best ? [...r, card] : r)), row: best, took: 0 };
}

export const rules = roundsRules<RowExtra>({
  id: "rowcards",
  name: "列カード",
  category: "cards",
  description: "同時に出したカードが小さい順に列へ並ぶ。6枚目を置いた人は、その列を引き取って失点",
  howToPlay: [
    `1〜${MAX_CARD} の数字カードを${HAND}枚ずつ持ちます。場には${ROWS}つの列があります。`,
    "みんな同時にカードを1枚出します。出したカードは小さい順に、「列の最後のカードより大きくて、一番近い」列の後ろに並びます。",
    `その列の${ROW_LEN + 1}枚目になったら、前の${ROW_LEN}枚を引き取って失点になります（出したカードが新しい列の1枚目）。`,
    "どの列の最後よりも小さいカードを出したら、失点が一番少ない列を引き取ります。",
    "カードの失点はふつう1、5の倍数は2、10の倍数は3、11・22…のぞろ目は5、55は7。手札を全部出したら終わり、失点が少ない人の勝ち。",
  ],
  rounds: HAND,
  unit: "失点",
  lowerWins: true,
  init: (n, rand) => {
    const deck = shuffled(Array.from({ length: MAX_CARD }, (_, i) => i + 1), rand);
    const rows = deck.slice(0, ROWS).map((v) => [v]);
    const hands = Array.from({ length: n }, (_, i) => deck.slice(ROWS + i * HAND, ROWS + (i + 1) * HAND).sort((a, b) => a - b));
    return { rows, hands, moves: [] };
  },
  // ほかの人の手札は隠す
  view: (s, seat) => ({ ...s.extra, hands: hideHands(s.extra.hands, seat, HIDDEN) }),
  choices: (s, seat) => s.extra.hands[seat],
  resolve: (s, picks) => {
    const nums = picks.map(Number);
    const order = nums.map((card, seat) => ({ seat, card })).sort((a, b) => a.card - b.card);
    let rows = s.extra.rows;
    const points = nums.map(() => 0);
    const moves: RowExtra["moves"] = [];
    for (const o of order) {
      const r = place(rows, o.card);
      rows = r.rows;
      points[o.seat] += r.took;
      moves.push({ ...o, row: r.row, took: r.took });
    }
    const hands = s.extra.hands.map((h, i) => h.filter((v) => v !== nums[i]));
    const takers = moves.filter((m) => m.took > 0);
    return {
      points,
      extra: { rows, hands, moves },
      note: takers.length ? takers.map((m) => `${m.card}で${m.took}失点`).join("・") : "だれも引き取らなかった",
    };
  },
  // CPU（テスト用）：ほかの人がいないつもりで置いてみて、失点が少なく、列のすぐ後ろに続くカードを選ぶ
  cpuPick: (s, seat, rand) =>
    pickBest(
      s.extra.hands[seat],
      (v) => {
        const r = place(s.extra.rows, v);
        const row = s.extra.rows[r.row];
        const gap = r.took > 0 ? 30 : v - row[row.length - 1];
        return -r.took * 10 - gap * 0.3 - (r.took === 0 && row.length >= ROW_LEN - 1 ? 6 : 0) + rand() * 2;
      },
      rand,
    ),
});
