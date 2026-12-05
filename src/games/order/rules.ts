import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom, shuffled } from "../../platform/random";

/** じゅんばんタッチ：ばらばらにならんだ 1〜16 を、じゅんばんにタッチする。かかった時間が短い人の勝ち */
export const COUNT = 16;
export const numbersOf = (seed: number): number[] => shuffled(Array.from({ length: COUNT }, (_, i) => i + 1), seededRandom(seed));
export const rules = challengeRules({
  id: "order",
  name: "じゅんばんタッチ",
  description: "ばらばらにならんだ 1〜16 の数を、1から順番にタッチする。はやくできた人の勝ち（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: [`1・2・3…と、${COUNT}まで順番に数をタッチしてね。かかった時間が点になります（少ないほどよい）。`, "まちがえたところをおしても、何もおきません。"],
  rounds: 2,
  min: 0,
  max: 120,
  lowerWins: true,
  unit: "びょう",
  format: (v) => v.toFixed(2),
  cpuScore: (rand) => 10 + rand() * 9,
});
