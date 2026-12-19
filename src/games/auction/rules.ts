import { pickBest } from "../../platform/kit/cpu";
import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * 数字オークション（3〜4人）：みんな 1〜15 の数字カードを1枚ずつ持っている。毎回、点数カード（-5〜10）が1枚出る。
 * みんな同時に数字カードを1枚出す。プラスの点数カードは一番大きい数を出した人、マイナスは一番小さい数を出した人がもらう。
 * ただし、同じ数を出した人どうしは打ち消しあう（残った人の中で決める）。だれも残らなければ、点数カードは次に持ちこし。
 * 使った数字カードは戻らない。15回やって、点数の合計が多い人の勝ち
 */
export const CARDS = Array.from({ length: 15 }, (_, i) => i + 1);
export const PRIZES = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export interface AuctionExtra {
  /** 席ごとの残りの数字カード */
  hands: number[][];
  /** 点数カードの順番 */
  prizes: number[];
  /** 持ちこしの点数カード */
  carry: number[];
}

/** 今の点数カード（持ちこしを足した合計） */
export const prizeOf = (x: AuctionExtra, round: number): number => x.prizes[round] + x.carry.reduce((a, b) => a + b, 0);

/** だれがもらうか（いなければ -1）。打ち消しあった数を除いて、プラスなら一番大きい数、マイナスなら一番小さい数 */
export function winnerOf(picks: number[], prize: number): number {
  const alone = picks.filter((v) => picks.filter((w) => w === v).length === 1);
  if (alone.length === 0) return -1;
  const best = prize >= 0 ? Math.max(...alone) : Math.min(...alone);
  return picks.indexOf(best);
}

export const rules = roundsRules<AuctionExtra>({
  id: "auction",
  minSeats: 3,
  name: "数字オークション",
  category: "mind",
  description: "1〜15のカードを同時に出して点数カードをせり落とす。同じ数を出した人どうしは打ち消しあう",
  howToPlay: [
    "みんな 1〜15 の数字カードを1枚ずつ持っています。毎回、点数カード（-5〜10）が1枚出ます。",
    "みんな同時に数字カードを1枚出します。プラスの点数カードは一番大きい数を出した人、マイナスの点数カードは一番小さい数を出した人がもらいます。",
    "同じ数を出した人どうしは打ち消しあって、もらえません（残った人の中で決めます）。だれも残らなければ、点数カードは次に持ちこし。",
    "使ったカードは戻りません。15回やって、点数の合計が多い人の勝ち。",
  ],
  rounds: PRIZES.length,
  unit: "点",
  init: (n, rand) => ({ hands: Array.from({ length: n }, () => [...CARDS]), prizes: shuffled(PRIZES, rand), carry: [] }),
  // この先の点数カードは隠す（今のラウンドまで）
  view: (s) => ({ ...s.extra, prizes: s.extra.prizes.map((v, r) => (r <= s.round ? v : 0)) }),
  choices: (s, seat) => s.extra.hands[seat],
  resolve: (s, picks) => {
    const nums = picks.map(Number);
    const prize = prizeOf(s.extra, s.round);
    const hands = s.extra.hands.map((h, i) => h.filter((v) => v !== nums[i]));
    const w = winnerOf(nums, prize);
    const tied = [...new Set(nums.filter((v) => nums.filter((x) => x === v).length > 1))].sort((a, b) => a - b);
    const tie = tied.length ? `${tied.join("・")}は打ち消し。` : "";
    if (w < 0) {
      const last = s.round + 1 >= s.rounds;
      return {
        points: nums.map(() => 0),
        extra: { ...s.extra, hands, carry: last ? [] : [...s.extra.carry, s.extra.prizes[s.round]] },
        note: `${tie}${last ? "だれももらえない" : `だれももらえず、${prize}点は次に持ちこし`}`,
      };
    }
    return { points: nums.map((_, i) => (i === w ? prize : 0)), extra: { ...s.extra, hands, carry: [] }, note: `${tie}${nums[w]}を出した人が${prize}点` };
  },
  // CPU（テスト用）：点数の大きさに合わせた数を出す（少しばらつかせる）
  cpuPick: (s, seat, rand) => {
    const prize = prizeOf(s.extra, s.round);
    const want = prize >= 0 ? 3 + prize * 1.1 : 2 - prize * 0.4;
    return pickBest(s.extra.hands[seat], (v) => -Math.abs(v - want) + rand() * 3, rand);
  },
});
