import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/** かぞえてみよう：ばらばらにちらばった絵の中から、言われた絵がいくつあるか数える */
export const TIME = 40;
export const PICTURE_COUNT = 18;
export interface CountQ {
  target: number;
  /** ならぶ絵（x, y は 0〜1） */
  items: { pic: number; x: number; y: number }[];
  answer: number;
  choices: number[];
}
export function questionsOf(seed: number, count = 40): CountQ[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const kinds = shuffled(Array.from({ length: PICTURE_COUNT }, (_, k) => k), rand).slice(0, 3);
    const target = kinds[0];
    const answer = randInt(rand, 2, i < 4 ? 5 : 8);
    const others = randInt(rand, 3, i < 4 ? 6 : 10);
    const pics = shuffled([...Array(answer).fill(target), ...Array.from({ length: others }, () => kinds[1 + Math.floor(rand() * 2)])], rand);
    // 重ならないよう、6×6 のマスにちらす
    const spots = shuffled(Array.from({ length: 36 }, (_, k) => k), rand);
    const items = pics.map((pic, k) => ({ pic, x: ((spots[k] % 6) + 0.2 + rand() * 0.6) / 6, y: (Math.floor(spots[k] / 6) + 0.2 + rand() * 0.6) / 6 }));
    const choices = shuffled([answer, answer + 1, answer - 1 > 0 ? answer - 1 : answer + 2], rand);
    return { target, items, answer, choices };
  });
}
export const rules = challengeRules({
  id: "count",
  name: "かぞえてみよう",
  description: "ちらばった絵の中から、言われた絵がいくつあるか数えて答える。正解の多い人の勝ち（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: [`上に出た絵が、いくつあるかな？ 数をえらんでね。正解は1点、まちがいは1点へります。時間は${TIME}びょう。`, "問題はみんな同じ。"],
  rounds: 2,
  min: -40,
  max: 40,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 5, 11),
});
