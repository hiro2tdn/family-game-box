import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** きんぎょすくい：およぐきんぎょを、タップしてすくう。ポイ（あみ）は12回でやぶれる。くろいきんぎょは3点 */
export const TIME = 30;
export const POI = 12;
export const R = 9;
export interface Fish {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  w: number;
  p: number;
  black: boolean;
}
export function fishOf(seed: number): Fish[] {
  const rand = seededRandom(seed);
  return Array.from({ length: 9 }, (_, k) => ({
    cx: 20 + rand() * 60,
    cy: 20 + rand() * 80,
    rx: 10 + rand() * 18,
    ry: 8 + rand() * 18,
    w: (0.6 + rand() * 1.1) * (rand() < 0.5 ? 1 : -1),
    p: rand() * 6.28,
    black: k < 2,
  }));
}
/** t びょうのときの位置 */
export const fishAt = (f: Fish, t: number) => ({ x: f.cx + Math.sin(f.w * t + f.p) * f.rx, y: f.cy + Math.sin(f.w * 0.8 * t + f.p * 1.3) * f.ry });
export const rules = challengeRules({
  id: "kingyo",
  name: "きんぎょすくい",
  category: "action",
  description: "およぐきんぎょを、タップしてすくう。ポイは12回でやぶれる。たくさんすくった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: ["きんぎょのいるところをタップすると、すくえます（赤は1点、くろは3点）。すくったきんぎょは、少しするとまた出てきます。", `ポイ（あみ）は${POI}回つかうとやぶれます。からぶりでも1回。時間は${TIME}びょう。きんぎょの動きはみんな同じ。`],
  rounds: 2,
  min: 0,
  max: POI * 3,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 6, 16),
});
