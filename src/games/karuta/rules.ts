import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/** えあわせかるた：読まれた名前の絵を、4まいの中からさがしてタッチ。絵は platform/ui/Pictures の番号 */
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
  name: "えあわせかるた",
  description: "出てきた名前の絵を、すばやくさがしてタッチ。たくさんとった人の勝ち（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: [`上に出てきた名前の絵をタッチしてね。正解は1点、まちがいは1点へります。時間は${TIME}びょう。`, "とちゅうから、絵のまい数がふえます。問題はみんな同じ。"],
  rounds: 2,
  min: -60,
  max: 80,
  unit: "まい",
  cpuScore: (rand) => randInt(rand, 10, 20),
});
