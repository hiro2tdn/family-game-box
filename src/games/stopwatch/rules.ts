import { challengeRules } from "../../platform/kit/challenge";

/** ぴったり10秒：見えない時計で、10秒ちょうどに止める。ずれの合計が小さい人の勝ち */
export const TARGET = 10;
/** 始めの何秒だけ時計が見えるか */
export const VISIBLE = 3;
export const rules = challengeRules({
  id: "stopwatch",
  name: "ぴったり10秒",
  description: "見えなくなる時計を、10秒ちょうどで止める。ずれが一番小さい人の勝ち",
  category: "action",
  howToPlay: [`スタートすると時計が動きます。${VISIBLE}秒たつと見えなくなるので、心の中で数えて、${TARGET}秒ちょうどだと思ったら「止める」を押してね。`, "ずれ（はやすぎ・おそすぎ）が点になります。"],
  rounds: 3,
  min: 0,
  max: 20,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(2),
  history: true,
  cpuScore: (rand) => Math.abs((rand() + rand() + rand() - 1.5) * 0.9),
});
