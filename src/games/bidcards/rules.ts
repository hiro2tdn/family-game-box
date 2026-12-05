import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * えらんで勝負：みんな同じ手札（1〜10）を持つ。毎回めくられる「お宝」に、手札を1まい同時に出す。
 * いちばん大きいカード（同じ数どうしは消える）を出した人がお宝をもらう。マイナスのお宝は、いちばん小さい人がもらってしまう
 */
export const HAND = 10;
export interface BidExtra {
  prizes: number[];
  hands: number[][];
}
/** お宝：+1〜+8 と −1〜−3（ぜんぶで10まい。順番はシード） */
export const PRIZES = [1, 2, 3, 4, 5, 6, 8, -1, -2, -3];

/** 同じ数を出した人どうしは消えて、のこった中で決める。みんな消えたらだれももらわない */
export function winnerOf(prize: number, picks: number[]): number {
  const count = new Map<number, number>();
  picks.forEach((p) => count.set(p, (count.get(p) ?? 0) + 1));
  const alive = picks.map((p, i) => ({ p, i })).filter(({ p }) => count.get(p) === 1);
  if (!alive.length) return -1;
  alive.sort((a, b) => (prize > 0 ? b.p - a.p : a.p - b.p));
  return alive[0].i;
}

export const rules = roundsRules<BidExtra>({
  id: "bidcards",
  name: "えらんで勝負",
  category: "cards",
  description: "めくられたお宝に、1〜10の手札を同時に1まい出す。大きいカードの人がもらえる。でも同じ数どうしは消えてしまう（2〜4人。足りない席は CPU）",
  howToPlay: [
    "みんな 1〜10 の手札を持っています。毎回お宝のカードがめくられるので、手札を1まいえらんで同時に出します。",
    "いちばん大きいカードを出した人が、お宝の点をもらいます。ただし、同じ数を出した人どうしは消えます。",
    "マイナスのお宝は、いちばん小さいカードを出した人がもらってしまいます。出したカードはもう使えません。10回で点の多い人の勝ち。",
  ],
  rounds: PRIZES.length,
  unit: "点",
  init: (n, rand) => ({ prizes: shuffled(PRIZES, rand), hands: Array.from({ length: n }, () => Array.from({ length: HAND }, (_, k) => k + 1)) }),
  choices: (s, seat) => s.extra.hands[seat],
  resolve: (s, picks) => {
    const prize = s.extra.prizes[s.round];
    const nums = picks.map(Number);
    const w = winnerOf(prize, nums);
    return {
      points: nums.map((_p, i) => (i === w ? prize : 0)),
      extra: { ...s.extra, hands: s.extra.hands.map((h, i) => h.filter((c) => c !== nums[i])) },
      note: w < 0 ? `お宝 ${prize}：みんな消えた` : `お宝 ${prize > 0 ? "+" : ""}${prize}`,
    };
  },
  // CPU：お宝の大きさに合わせたカード（少しばらつく）。マイナスなら小さすぎないカード
  cpuPick: (s, seat, rand) => {
    const hand = s.extra.hands[seat];
    const prize = s.extra.prizes[s.round];
    const want = prize > 0 ? (prize / 8) * (hand.length - 1) : (hand.length - 1) * 0.4;
    const i = Math.max(0, Math.min(hand.length - 1, Math.round(want + (rand() - 0.5) * 3)));
    return hand[i];
  },
});
