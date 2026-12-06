import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** 仲間はずれ：同じ絵が並ぶ中に、1つだけ違う絵がある。すばやく見つける。だんだんマスが増える */
export const TIME = 30;
export const PICTURE_COUNT = 18;
export interface OddQ {
  size: number;
  base: number;
  odd: number;
  at: number;
}
export function questionsOf(seed: number, count = 60): OddQ[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const size = i < 4 ? 3 : i < 10 ? 4 : 5;
    const base = Math.floor(rand() * PICTURE_COUNT);
    const odd = (base + 1 + Math.floor(rand() * (PICTURE_COUNT - 1))) % PICTURE_COUNT;
    return { size, base, odd, at: Math.floor(rand() * size * size) };
  });
}
export const rules = challengeRules({
  id: "odd",
  name: "仲間はずれ",
  description: "同じ絵の中に1つだけまじった、違う絵を見つける。たくさん見つけた人の勝ち",
  category: "brain",
  howToPlay: [`1つだけ違う絵をタッチしてね。正解は1点、間違いは1点へります。時間は${TIME}秒。`, "だんだん絵の数が増えます。問題はみんな同じ。"],
  rounds: 2,
  min: -60,
  max: 80,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 9, 18),
});
