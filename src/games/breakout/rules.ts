import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** ブロックくずし：板でボールをはねかえして、ブロックをこわす。40びょうでこわした数（ボールを落とすと3びょうまつ） */
export const TIME = 40;
export const COLS = 7;
export const ROWS = 5;
export const rules = challengeRules({
  id: "breakout",
  name: "ブロックくずし",
  description: "板を動かしてボールをはねかえし、ブロックをこわす。40びょうでたくさんこわした人の勝ち（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: ["画面を指でなぞると、下の板が左右に動きます。ボールをはねかえして、上のブロックをこわしてね。", `ボールを落とすと、少しまってから次のボールが出ます。${TIME}びょうでこわした数が点。ぜんぶこわすと、ボーナスがつきます。`],
  rounds: 2,
  min: 0,
  max: COLS * ROWS + TIME,
  unit: "こ",
  cpuScore: (rand) => randInt(rand, 9, 24),
});
