import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom, shuffled } from "../../platform/random";

/** 順番タッチ：ばらばらに並んだ 1〜16 を、順番にタッチする。かかった時間が短い人の勝ち */
export const COUNT = 16;
export const numbersOf = (seed: number): number[] => shuffled(Array.from({ length: COUNT }, (_, i) => i + 1), seededRandom(seed));
export const rules = challengeRules({
  id: "order",
  name: "順番タッチ",
  description: "ばらばらに並んだ 1〜16 の数を、1から順番にタッチする。早くできた人の勝ち",
  category: "brain",
  howToPlay: [`1・2・3…と、${COUNT}まで順番に数をタッチしてね。かかった時間が点になります（少ないほどよい）。`, "間違えたところを押しても、何もおきません。"],
  rounds: 2,
  min: 0,
  max: 120,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(2),
  cpuScore: (rand) => 10 + rand() * 9,
});
