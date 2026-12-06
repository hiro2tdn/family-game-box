import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** ブロック崩し：板でボールをはねかえして、ブロックをこわす。40秒でこわした数（ボールを落とすと3秒まつ） */
export const TIME = 40;
export const COLS = 7;
export const ROWS = 5;
export const rules = challengeRules({
  id: "breakout",
  name: "ブロック崩し",
  description: "板を動かしてボールをはねかえし、ブロックをこわす。40秒でたくさんこわした人の勝ち",
  category: "action",
  howToPlay: ["画面を指でなぞると、下の板が左右に動きます。ボールをはねかえして、上のブロックをこわしてね。", `ボールを落とすと、少しまってから次のボールが出ます。${TIME}秒でこわした数が点。全部こわすと、ボーナスがつきます。`],
  rounds: 2,
  min: 0,
  max: COLS * ROWS + TIME,
  unit: "個",
  cpuScore: (rand) => randInt(rand, 9, 24),
});
