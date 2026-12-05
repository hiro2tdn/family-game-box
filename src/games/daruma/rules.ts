import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * だるまさんがころんだ：「すすむ」をおしている間だけ進む。おにがふりむいている間に動いたら、スタートへもどされる。
 * 20びょうでゴールまで（100）。ゴールしたら、のこり時間×5 がボーナス
 */
export const TIME = 20;
export const GOAL = 100;
export const SPEED = 14;
/** おにが後ろを向いている時間と、ふりむいている時間を交互に（シードで決まる） */
export function scheduleOf(seed: number): { from: number; to: number }[] {
  const rand = seededRandom(seed);
  const looks: { from: number; to: number }[] = [];
  let t = 1.5 + rand() * 2;
  while (t < TIME) {
    const len = 1.1 + rand() * 1.2;
    looks.push({ from: t, to: t + len });
    t += len + 0.9 + rand() * 2.6;
  }
  return looks;
}
/** ふりむく少し前に「ころんだ」の合図が出る */
export const WARN = 0.55;
export const rules = challengeRules({
  id: "daruma",
  name: "だるまさんがころんだ",
  description: "おにが後ろを向いている間だけ進む。ふりむいたときに動いたらスタートへ。はやくゴールした人の勝ち（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: ["「すすむ」をおしている間だけ前に進みます。", "おにがふりむいている間（目が見えている間）に動いたら、スタートにもどされます。「…ころんだ！」が出たら、すぐ手をはなしてね。", `${TIME}びょうで進んだところが点。ゴールしたら、のこり時間のボーナスがつきます。`],
  rounds: 2,
  min: 0,
  max: GOAL + TIME * 5,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 55, 125),
});
