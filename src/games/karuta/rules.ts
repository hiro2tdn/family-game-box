import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/** 絵合わせかるた：読まれた名前の絵を、4枚の中から探してタッチ。絵は platform/ui/Pictures の番号 */
export const TIME = 30;
export const PICTURE_COUNT = 18;
export interface KarutaQ {
  answer: number;
  cards: number[];
}
export function questionsOf(seed: number, count = 60): KarutaQ[] {
  const rand = seededRandom(seed);
  const all = Array.from({ length: PICTURE_COUNT }, (_, i) => i);
  return Array.from({ length: count }, (_, i) => {
    const cards = shuffled(all, rand).slice(0, i < 6 ? 4 : 6);
    return { answer: cards[Math.floor(rand() * cards.length)], cards };
  });
}
export const rules = challengeRules({
  id: "karuta",
  name: "絵合わせかるた",
  description: "出てきた名前の絵を、すばやくさがしてタッチ。たくさんとった人の勝ち",
  category: "action",
  howToPlay: [`上に出てきた名前の絵をタッチしてね。正解は1点、間違いは1点へります。時間は${TIME}秒。`, "とちゅうから、絵のまい数が増えます。問題はみんな同じ。"],
  rounds: 2,
  min: -60,
  max: 80,
  unit: "枚",
  cpuScore: (rand) => randInt(rand, 10, 20),
});
