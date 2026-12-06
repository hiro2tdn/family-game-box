import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * 競り落とし：お宝が1つずつ出てくる。みんな同時に、手持ちのコインから出す数（0〜）を選ぶ。
 * 一番多く出した人がお宝をもらい、出したコインをはらう（同じ数なら、だれももらわず、はらわない）。
 * 最後に、お宝の点＋残ったコインの半分
 */
export const COINS = 15;
export const ITEMS = [1, 2, 3, 4, 5, 6, 7, 9];
export const MAX_BID = 8;
export interface AuctionExtra {
  items: number[];
  coins: number[];
}
export const rules = roundsRules<AuctionExtra>({
  id: "auction",
  minSeats: 3,
  name: "競り落とし",
  category: "cards",
  description: "出てきたお宝に、手持ちのコインをいくつ出すか同時に選ぶ。一番多く出した人のもの。コインの使いどころが大事",
  howToPlay: [
    `コインは1人${COINS}枚。お宝（1〜9点）が1つずつ出てくるので、出すコインの数（0〜${MAX_BID}）を同時に選びます。`,
    "一番多く出した人がお宝をもらい、そのコインをはらいます。一番多い人が2人以上なら、だれももらわず、だれもはらいません。",
    `お宝${ITEMS.length}個が終わったら、残ったコイン2枚で1点になります。合計の多い人の勝ち。`,
  ],
  rounds: ITEMS.length,
  unit: "点",
  init: (n, rand) => ({ items: shuffled(ITEMS, rand), coins: Array(n).fill(COINS) }),
  choices: (s, seat) => Array.from({ length: Math.min(MAX_BID, s.extra.coins[seat]) + 1 }, (_, k) => k),
  resolve: (s, picks) => {
    const bids = picks.map(Number);
    const top = Math.max(...bids);
    const tops = bids.filter((b) => b === top).length;
    const w = top > 0 && tops === 1 ? bids.indexOf(top) : -1;
    const item = s.extra.items[s.round];
    const coins = s.extra.coins.map((c, i) => (i === w ? c - top : c));
    const last = s.round + 1 >= s.rounds;
    return {
      points: bids.map((_b, i) => (i === w ? item : 0) + (last ? Math.floor(coins[i] / 2) : 0)),
      extra: { ...s.extra, coins },
      note: w < 0 ? `お宝${item}：引き分け（だれももらえない）` : `お宝${item}：${top}枚で落とした`,
    };
  },
  // CPU：お宝の点くらいのコイン（手持ちが多いと少し多め）
  cpuPick: (s, seat, rand) => {
    const item = s.extra.items[s.round];
    const max = Math.min(MAX_BID, s.extra.coins[seat]);
    return Math.max(0, Math.min(max, Math.round(item * 0.8 + (rand() - 0.5) * 3)));
  },
});
