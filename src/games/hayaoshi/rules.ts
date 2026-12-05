import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/** はやおし：画面が「いま！」に変わったら、すぐおす。3回の平均の時間が短い人の勝ち。早すぎたら1びょう */
export const TRIES = 3;
export const EARLY = 1;
export const waitsOf = (seed: number) => {
  const rand = seededRandom(seed);
  return Array.from({ length: TRIES }, () => 1.2 + rand() * 2.8);
};
export const rules = challengeRules({
  id: "hayaoshi",
  name: "はやおし",
  description: "画面が「いま！」に変わったしゅんかんにおす。はやくおせた人の勝ち（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: [`「まって…」のあと、画面が「いま！」に変わったらすぐにおしてね。${TRIES}回の平均の時間が点です（少ないほどよい）。`, `「いま！」の前におすと、その回は${EARLY}びょうになります。`],
  rounds: 2,
  min: 0,
  max: 5,
  lowerWins: true,
  unit: "びょう",
  format: (v) => v.toFixed(2),
  cpuScore: (rand) => 0.26 + rand() * 0.2,
});
