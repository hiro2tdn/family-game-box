import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/** 早押し：画面が「いま！」に変わったら、すぐおす。3回の平均の時間が短い人の勝ち。早すぎたら1秒 */
export const TRIES = 3;
export const EARLY = 1;
export const waitsOf = (seed: number) => {
  const rand = seededRandom(seed);
  return Array.from({ length: TRIES }, () => 1.2 + rand() * 2.8);
};
export const rules = challengeRules({
  id: "hayaoshi",
  name: "早押し",
  description: "画面が「いま！」に変わったしゅんかんにおす。早くおせた人の勝ち",
  category: "action",
  howToPlay: [`「待って…」のあと、画面が「いま！」に変わったらすぐに押してね。${TRIES}回の平均の時間が点です（少ないほどよい）。`, `「いま！」の前に押すと、その回は${EARLY}秒になります。`],
  rounds: 2,
  min: 0,
  max: 5,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(2),
  cpuScore: (rand) => 0.26 + rand() * 0.2,
});
