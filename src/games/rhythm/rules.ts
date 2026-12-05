import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** リズムタップ：上から落ちてくる音ぷが線にかさなったときにタップ。ぴったりは2点、おしいは1点 */
export const BEAT = 0.5;
export const NOTES = 40;
export const GREAT = 0.09;
export const GOOD = 0.2;
/** 音ぷの時間（びょう）。拍の上に、シードで決まった並びで出てくる（だんだん細かくなる） */
export function notesOf(seed: number): number[] {
  const rand = seededRandom(seed);
  const out: number[] = [];
  let t = 2;
  while (out.length < NOTES) {
    out.push(Math.round(t * 1000) / 1000);
    const late = out.length > NOTES / 2;
    t += BEAT * (rand() < (late ? 0.4 : 0.15) ? 0.5 : rand() < 0.3 ? 2 : 1);
  }
  return out;
}
export const rules = challengeRules({
  id: "rhythm",
  name: "リズムタップ",
  category: "action",
  description: "落ちてくる音ぷが線にかさなったときにタップ。ぴったりのタイミングで、たくさん点をとった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: ["音ぷが上から落ちてきます。下の線にかさなったときに、ボタンをタップしてね。", `ぴったりは2点、少しずれたら1点。音ぷは${NOTES}こ。ならびはみんな同じ。`],
  rounds: 2,
  min: 0,
  max: NOTES * 2,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 35, 70),
});
