import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** 覚えて並べ：光った順番を覚えて、同じ順におす。だんだん長くなる。できた長さが点 */
export const PADS = 4;
export const MAX = 30;
export const sequenceOf = (seed: number): number[] => {
  const rand = seededRandom(seed);
  return Array.from({ length: MAX }, () => Math.floor(rand() * PADS));
};
export const rules = challengeRules({
  id: "simon",
  name: "覚えて並べ",
  description: "光ったボタンの順番を覚えて、同じ順におす。1つずつ長くなっていく。どこまで覚えられるか",
  category: "brain",
  howToPlay: ["4つのボタンが順番に光ります。光りおわったら、同じ順番で押してね。", "できたら1つ長くなります。間違えたら、そこまでにできた長さが点です。"],
  rounds: 2,
  min: 0,
  max: MAX,
  unit: "個",
  cpuScore: (rand) => randInt(rand, 4, 9),
});
