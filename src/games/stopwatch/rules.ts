import { challengeRules } from "../../platform/kit/challenge";

/** ぴったり10びょう：見えない時計で、10びょうちょうどにとめる。ずれの合計が小さい人の勝ち */
export const TARGET = 10;
/** はじめの何びょうだけ時計が見えるか */
export const VISIBLE = 3;
export const rules = challengeRules({
  id: "stopwatch",
  name: "ぴったり10びょう",
  description: "見えなくなる時計を、10びょうちょうどでとめる。ずれがいちばん小さい人の勝ち（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: [`スタートすると時計が動きます。${VISIBLE}びょうたつと見えなくなるので、心の中で数えて、${TARGET}びょうちょうどだと思ったら「とめる」をおしてね。`, "ずれ（はやすぎ・おそすぎ）が点になります。"],
  rounds: 3,
  min: 0,
  max: 20,
  lowerWins: true,
  unit: "びょう",
  format: (v) => v.toFixed(2),
  cpuScore: (rand) => Math.abs((rand() + rand() + rand() - 1.5) * 0.9),
});
