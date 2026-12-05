import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/**
 * てんびんパズル：まる・さんかく・しかくの重さのヒント（2つのつりあったてんびん）を見て、
 * 新しいてんびんが どちらにかたむくか（つりあうか）を当てる
 */
export const TIME = 45;
export const SHAPES = ["まる", "さんかく", "しかく"];
export interface BalanceQ {
  /** 形ごとの重さ（1・2・3 のどれか） */
  weight: number[];
  /** ヒント：左の形・右の形（つりあっている） */
  hints: [number[], number[]][];
  left: number[];
  right: number[];
  answer: "left" | "right" | "same";
}
const sum = (q: { weight: number[] }, xs: number[]) => xs.reduce((a, x) => a + q.weight[x], 0);
export function questionsOf(seed: number, count = 40): BalanceQ[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, () => {
    // 形 → 重さ（1・2・3 のならびをまぜる）
    const order = shuffled([0, 1, 2], rand);
    const weight = [0, 0, 0];
    order.forEach((shape, k) => (weight[shape] = k + 1));
    const [a, b, c] = order;
    const hints: [number[], number[]][] = [
      [[a, a], [b]],
      [[a, b], [c]],
    ];
    const pickSide = () => Array.from({ length: 1 + Math.floor(rand() * 3) }, () => Math.floor(rand() * 3));
    let left = pickSide();
    let right = pickSide();
    // 同じ形の組は出さない
    while (left.slice().sort().join() === right.slice().sort().join()) right = pickSide();
    if (rand() < 0.25) {
      // つりあう問題も出す
      left = [c];
      right = rand() < 0.5 ? [a, a, a] : [a, b];
    }
    const q = { weight, hints, left, right };
    const d = sum(q, left) - sum(q, right);
    return { ...q, answer: d > 0 ? "left" : d < 0 ? "right" : "same" };
  });
}
export const rules = challengeRules({
  id: "balance",
  name: "てんびんパズル",
  category: "brain",
  description: "つりあったてんびんのヒントから、形の重さを考えて、新しいてんびんのかたむきを当てる（2〜4人。足りない席は CPU）",
  howToPlay: ["上の2つのてんびんは、つりあっています。それをヒントに、まる・さんかく・しかくの重さを考えてね。", `下のてんびんが「左がおもい」「つりあう」「右がおもい」のどれかをえらびます。正解は1点、まちがいは1点へります。時間は${TIME}びょう。問題はみんな同じ。`],
  rounds: 2,
  min: -40,
  max: 40,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 4, 10),
});
