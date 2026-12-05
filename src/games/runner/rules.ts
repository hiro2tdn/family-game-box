import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/** ジャンプでよけて：走るいぬの前に出てくるじゃまものを、タップでジャンプしてよける。走れた時間が点 */
export const TIME = 30;
export function obstaclesOf(seed: number): { at: number; tall: boolean }[] {
  const rand = seededRandom(seed);
  const out: { at: number; tall: boolean }[] = [];
  for (let at = 2.6; at < TIME + 2; at += 0.75 + rand() * 1.3 - Math.min(0.3, at * 0.008)) out.push({ at, tall: rand() < 0.3 });
  return out;
}
export const rules = challengeRules({
  id: "runner",
  name: "ジャンプでよけて",
  description: "走るいぬの前に出てくるじゃまものを、タップでジャンプしてよける。ながく走れた人の勝ち（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: ["画面をタップするとジャンプします。じゃまものにぶつかったらおしまい。", `走れた時間が点（いちばん長くて${TIME}びょう）。だんだん速くなります。`],
  rounds: 2,
  min: 0,
  max: TIME,
  unit: "びょう",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => 6 + rand() * 22,
});
