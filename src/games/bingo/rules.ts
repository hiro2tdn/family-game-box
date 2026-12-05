import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * えらんでビンゴ：みんなちがうカード（4×4。1〜25 のうち16こ）。毎回みんなが同時に1つ数をよぶ。
 * よばれた数はみんなのカードであく。たて・よこ・ななめが1列そろうたびに1点
 */
export const N = 4;
export const MAX_NUM = 25;
export const LINES: number[][] = [
  ...[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => r * N + c)),
  ...[0, 1, 2, 3].map((c) => [0, 1, 2, 3].map((r) => r * N + c)),
  [0, 5, 10, 15],
  [3, 6, 9, 12],
];
export interface BingoExtra {
  cards: number[][];
  called: number[];
}
export const linesOf = (card: number[], called: number[]) => LINES.filter((l) => l.every((i) => called.includes(card[i]))).length;

export const rules = roundsRules<BingoExtra>({
  id: "bingo",
  name: "えらんでビンゴ",
  category: "mind",
  description: "よぶ数をみんなが同時にえらぶビンゴ。自分のカードにあって、ほかの人のカードにない数をよぶのがコツ（2〜4人。足りない席は CPU）",
  howToPlay: [
    "みんな、ちがう数がならんだカードを持っています（ほかの人のカードも見えます）。毎回、1〜25 からまだよばれていない数を1つえらびます。",
    "えらばれた数は、みんなのカードであきます。たて・よこ・ななめが1列そろうたびに1点。",
    "6回で点の多い人の勝ち。",
  ],
  rounds: 6,
  unit: "列",
  init: (n, rand) => ({
    cards: Array.from({ length: n }, () => shuffled(Array.from({ length: MAX_NUM }, (_, k) => k + 1), rand).slice(0, N * N)),
    called: [],
  }),
  choices: (s) => Array.from({ length: MAX_NUM }, (_, k) => k + 1).filter((x) => !s.extra.called.includes(x)),
  resolve: (s, picks) => {
    const called = [...new Set([...s.extra.called, ...picks.map(Number)])];
    return {
      points: s.extra.cards.map((c) => linesOf(c, called) - linesOf(c, s.extra.called)),
      extra: { ...s.extra, called },
      note: `よばれた数：${[...new Set(picks.map(Number))].sort((a, b) => a - b).join("・")}`,
    };
  },
  // CPU：自分のカードにあって、列がそろいそうな数（ほかの人のカードにある数は少しさける）
  cpuPick: (s, seat, rand) => {
    const mine = s.extra.cards[seat];
    const left = Array.from({ length: MAX_NUM }, (_, k) => k + 1).filter((x) => !s.extra.called.includes(x));
    let best = left[0];
    let bestV = -Infinity;
    for (const x of left) {
      const i = mine.indexOf(x);
      let v = rand() * 0.5;
      if (i >= 0) v += 1 + Math.max(...LINES.filter((l) => l.includes(i)).map((l) => l.filter((k) => s.extra.called.includes(mine[k])).length));
      v -= s.extra.cards.filter((c, k) => k !== seat && c.includes(x)).length * 0.3;
      if (v > bestV) {
        bestV = v;
        best = x;
      }
    }
    return best;
  },
});
