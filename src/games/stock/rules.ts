import { roundsRules } from "../../platform/kit/rounds";
import { dieRoll, mixSeed } from "../../platform/random";

/**
 * かぶかぶマーケット：いぬ・ねこ・とりの3つのお店のかぶ。毎回「どれかを1かぶ買う」「ぜんぶ売る」「なにもしない」をえらぶ。
 * かぶのねだんはサイコロで上がり下がりし、買った人が多いほど上がる。おわりのときの「お金＋かぶのねうち」で競う
 */
export const SHOPS = ["いぬ", "ねこ", "とり"];
export const CASH = 20;
export const ROUNDS = 8;
/** お店ごとのサイコロの目 → ねだんの動き（いぬはおだやか、とりは大きく動く） */
export const MOVES = [
  [-1, -1, 0, 1, 1, 2],
  [-2, -1, 0, 1, 2, 2],
  [-4, -2, -1, 1, 3, 5],
];
export interface StockExtra {
  price: number[];
  cash: number[];
  shares: number[][];
  /** 前のラウンドのねだんの動き */
  moved: number[] | null;
}
export const worth = (x: StockExtra, i: number) => x.cash[i] + x.shares[i].reduce((a, n, k) => a + n * x.price[k], 0);

export const rules = roundsRules<StockExtra>({
  id: "stock",
  name: "かぶかぶマーケット",
  category: "dice",
  description: "いぬ・ねこ・とりのお店のかぶを、ねだんを見て買ったり売ったりする。さいごにいちばんお金もちの人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `はじめのお金は${CASH}。毎回「どれかを1かぶ買う」「かぶをぜんぶ売る」「なにもしない」から1つえらびます（売り買いは今のねだん）。`,
    "そのあと、かぶのねだんがサイコロで動きます（いぬはおだやか、とりは大きく動く）。買った人が多いお店は、その人数だけさらに上がります。ねだんは1より下がりません。",
    `点は「お金＋かぶのねうち」がふえた分。${ROUNDS}回で点の多い人の勝ち。`,
  ],
  rounds: ROUNDS,
  unit: "円",
  init: (n) => ({ price: [5, 5, 5], cash: Array(n).fill(CASH), shares: Array.from({ length: n }, () => [0, 0, 0]), moved: null }),
  choices: (s, seat) => [...SHOPS.map((_n, k) => `buy${k}`).filter((_c, k) => s.extra.cash[seat] >= s.extra.price[k]), ...(s.extra.shares[seat].some((n) => n > 0) ? ["sell"] : []), "wait"],
  resolve: (s, picks, ) => {
    const x = s.extra;
    const cash = x.cash.slice();
    const shares = x.shares.map((sh) => sh.slice());
    picks.forEach((p, i) => {
      if (p === "sell") {
        cash[i] += shares[i].reduce((a, n, k) => a + n * x.price[k], 0);
        shares[i] = [0, 0, 0];
      } else if (typeof p === "string" && p.startsWith("buy")) {
        const k = Number(p.slice(3));
        cash[i] -= x.price[k];
        shares[i][k]++;
      }
    });
    const moved = x.price.map((_p, k) => MOVES[k][dieRoll(mixSeed(s.seed, 300 + s.round * 3 + k), 0) - 1] + picks.filter((p) => p === `buy${k}`).length);
    const price = x.price.map((p, k) => Math.max(1, p + moved[k]));
    const next = { price, cash, shares, moved };
    return {
      points: picks.map((_p, i) => worth(next, i) - worth(x, i)),
      extra: next,
      note: `ねだん：${SHOPS.map((n, k) => `${n}${price[k]}`).join("・")}`,
    };
  },
  // CPU：安いかぶを買い、高くなったら売る
  cpuPick: (s, seat, rand) => {
    const x = s.extra;
    const held = x.shares[seat].reduce((a, n, k) => a + n * x.price[k], 0);
    if (held > 0 && (x.price.some((p, k) => x.shares[seat][k] > 0 && p >= 9) || s.round === s.rounds - 1)) return "sell";
    const can = SHOPS.map((_n, k) => k).filter((k) => x.cash[seat] >= x.price[k]);
    if (!can.length || rand() < 0.15) return "wait";
    can.sort((a, b) => x.price[a] - x.price[b]);
    return `buy${can[rand() < 0.7 ? 0 : can.length - 1]}`;
  },
});
