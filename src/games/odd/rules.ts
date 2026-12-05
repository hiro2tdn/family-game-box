import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** なかまはずれ：同じ絵がならぶ中に、1つだけちがう絵がある。すばやく見つける。だんだんマスがふえる */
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
  name: "なかまはずれ",
  description: "同じ絵の中に1つだけまじった、ちがう絵を見つける。たくさん見つけた人の勝ち（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: [`1つだけちがう絵をタッチしてね。正解は1点、まちがいは1点へります。時間は${TIME}びょう。`, "だんだん絵の数がふえます。問題はみんな同じ。"],
  rounds: 2,
  min: -60,
  max: 80,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 9, 18),
});
