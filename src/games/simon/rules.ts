import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** おぼえてならべ：光った順番をおぼえて、同じ順におす。だんだん長くなる。できた長さが点 */
export const PADS = 4;
export const MAX = 30;
export const sequenceOf = (seed: number): number[] => {
  const rand = seededRandom(seed);
  return Array.from({ length: MAX }, () => Math.floor(rand() * PADS));
};
export const rules = challengeRules({
  id: "simon",
  name: "おぼえてならべ",
  description: "光ったボタンの順番をおぼえて、同じ順におす。1つずつ長くなっていく。どこまでおぼえられるか（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: ["4つのボタンが順番に光ります。光りおわったら、同じ順番でおしてね。", "できたら1つ長くなります。まちがえたら、そこまでにできた長さが点です。"],
  rounds: 2,
  min: 0,
  max: MAX,
  unit: "こ",
  cpuScore: (rand) => randInt(rand, 4, 9),
});
