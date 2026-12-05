import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/** かげあて：まっくろなかげが、どの絵のかげかを当てる。だんだん かげがかたむいたり、小さくなったりする */
export const TIME = 30;
export const PICTURE_COUNT = 18;
export interface ShadowQ {
  answer: number;
  choices: number[];
  rotate: number;
  scale: number;
}
export function questionsOf(seed: number, count = 50): ShadowQ[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const choices = shuffled(Array.from({ length: PICTURE_COUNT }, (_, k) => k), rand).slice(0, 4);
    return { answer: choices[Math.floor(rand() * 4)], choices, rotate: i < 4 ? 0 : Math.round((rand() * 2 - 1) * Math.min(150, i * 12)), scale: i < 8 ? 1 : 0.6 + rand() * 0.4 };
  });
}
export const rules = challengeRules({
  id: "shadow",
  name: "かげあて",
  category: "brain",
  description: "まっくろなかげを見て、どの絵のかげか当てる。たくさん当てた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [`上のかげが、下の4つの絵のどれのかげかをえらんでね。とちゅうから、かげがかたむいたり小さくなったりします。`, `正解は1点、まちがいは1点へります。時間は${TIME}びょう。問題はみんな同じ。`],
  rounds: 2,
  min: -50,
  max: 50,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 8, 16),
});
