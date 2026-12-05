import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * せりおとし：お宝が1つずつ出てくる。みんな同時に、手もちのコインから出す数（0〜）をえらぶ。
 * いちばん多く出した人がお宝をもらい、出したコインをはらう（同じ数なら、だれももらわず、はらわない）。
 * さいごに、お宝の点＋のこったコインの半分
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
  name: "せりおとし",
  category: "cards",
  description: "出てきたお宝に、手もちのコインをいくつ出すか同時にえらぶ。いちばん多く出した人のもの。コインのつかいどころが大事（3〜4人。足りない席は CPU）",
  howToPlay: [
    `コインは1人${COINS}まい。お宝（1〜9点）が1つずつ出てくるので、出すコインの数（0〜${MAX_BID}）を同時にえらびます。`,
    "いちばん多く出した人がお宝をもらい、そのコインをはらいます。いちばん多い人が2人以上なら、だれももらわず、だれもはらいません。",
    `お宝${ITEMS.length}こがおわったら、のこったコイン2まいで1点になります。合計の多い人の勝ち。`,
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
      note: w < 0 ? `お宝${item}：ひきわけ（だれももらえない）` : `お宝${item}：${top}まいでおとした`,
    };
  },
  // CPU：お宝の点くらいのコイン（手もちが多いと少し多め）
  cpuPick: (s, seat, rand) => {
    const item = s.extra.items[s.round];
    const max = Math.min(MAX_BID, s.extra.coins[seat]);
    return Math.max(0, Math.min(max, Math.round(item * 0.8 + (rand() - 0.5) * 3)));
  },
});
