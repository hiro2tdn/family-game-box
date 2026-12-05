import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** れんだきょうそう：10びょうのあいだに、ボタンを何回おせるか */
export const TIME = 10;
export const rules = challengeRules({
  id: "renda",
  name: "れんだきょうそう",
  description: "10びょうのあいだに、ボタンを何回おせるかをきそう（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: [`スタートしたら、${TIME}びょうのあいだ、まん中の大きなボタンをどんどんおしてね。`, "指を何本つかってもいいよ。"],
  rounds: 2,
  min: 0,
  max: 300,
  unit: "回",
  cpuScore: (rand) => randInt(rand, 45, 80),
});
