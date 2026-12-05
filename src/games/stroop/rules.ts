import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** いろことば：文字の「色」をえらぶ（書いてあることばにだまされない） */
export const TIME = 30;
export const COLORS = [
  { name: "あか", css: "#d4463c" },
  { name: "あお", css: "#3f7fc8" },
  { name: "きいろ", css: "#e0b000" },
  { name: "みどり", css: "#3a9a5c" },
];
export interface Card {
  word: number;
  ink: number;
}
export function cardsOf(seed: number, count = 80): Card[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const word = Math.floor(rand() * 4);
    // ほとんどは、ことばと色がちがう
    const ink = rand() < 0.2 ? word : (word + 1 + Math.floor(rand() * 3)) % 4;
    return { word, ink };
  });
}
export const rules = challengeRules({
  id: "stroop",
  name: "いろことば",
  description: "「あか」「あお」などのことばが、ちがう色で書いてある。ことばではなく、文字の色をえらぶ（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: [`書いてあることばではなく、文字の「色」のボタンをおしてね。正解は1点、まちがいは1点へります。時間は${TIME}びょう。`],
  rounds: 2,
  min: -80,
  max: 80,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 11, 22),
});
