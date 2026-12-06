import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** 連打競争：10秒の間に、ボタンを何回おせるか */
export const TIME = 10;
export const rules = challengeRules({
  id: "renda",
  name: "連打競争",
  description: "10秒の間に、ボタンを何回おせるかをきそう",
  category: "action",
  howToPlay: [`スタートしたら、${TIME}秒の間、真ん中の大きなボタンをどんどんおしてね。`, "指を何本つかってもいいよ。"],
  rounds: 2,
  min: 0,
  max: 300,
  unit: "回",
  cpuScore: (rand) => randInt(rand, 45, 80),
});
