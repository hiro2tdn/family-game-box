import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** 色言葉：文字の「色」を選ぶ（書いてある言葉にだまされない） */
export const TIME = 30;
export const COLORS = [
  { name: "赤", css: "#d4463c" },
  { name: "青", css: "#3f7fc8" },
  { name: "黄色", css: "#e0b000" },
  { name: "緑", css: "#3a9a5c" },
];
export interface Card {
  word: number;
  ink: number;
}
export function cardsOf(seed: number, count = 80): Card[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const word = Math.floor(rand() * 4);
    // ほとんどは、言葉と色が違う
    const ink = rand() < 0.2 ? word : (word + 1 + Math.floor(rand() * 3)) % 4;
    return { word, ink };
  });
}
export const rules = challengeRules({
  id: "stroop",
  name: "色言葉",
  description: "「赤」「青」などの言葉が、違う色で書いてある。言葉ではなく、文字の色を選ぶ",
  category: "brain",
  howToPlay: [`書いてある言葉ではなく、文字の「色」のボタンを押してね。正解は1点、間違いは1点へります。時間は${TIME}秒。`],
  rounds: 2,
  min: -80,
  max: 80,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 11, 22),
});
