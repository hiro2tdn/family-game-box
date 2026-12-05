import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * ふくわらい：顔を少しのあいだ見ておぼえる。顔がきえたら、目・まゆ・はな・くちを、あったと思うところにおく。
 * おいた場所が正しい場所に近いほど高い点（100点まん点）
 */
export const PARTS = ["みぎのまゆ", "ひだりのまゆ", "みぎの目", "ひだりの目", "はな", "くち"] as const;
/** 顔の大きさは 100×120。正しい場所（シードで少しずれる。みんな同じ） */
export function targetsOf(seed: number): [number, number][] {
  const rand = seededRandom(seed);
  const j = (v: number, d: number) => Math.round((v + (rand() * 2 - 1) * d) * 10) / 10;
  const eyeY = j(52, 8);
  const gap = j(17, 5);
  const browY = eyeY - j(13, 3);
  return [
    [50 - gap, browY],
    [50 + gap, browY],
    [50 - gap, eyeY],
    [50 + gap, eyeY],
    [j(50, 4), j(72, 5)],
    [j(50, 6), j(90, 5)],
  ];
}
/** ずれ（平均のきょり）から点 */
export const scoreOf = (targets: [number, number][], placed: [number, number][]) => {
  const d = targets.reduce((a, [x, y], i) => a + Math.hypot(x - placed[i][0], y - placed[i][1]), 0) / targets.length;
  return Math.max(0, Math.round(100 - d * 3));
};
export const rules = challengeRules({
  id: "fukuwarai",
  name: "ふくわらい",
  category: "words",
  description: "顔をおぼえて、目・まゆ・はな・くちを、見えない顔の上におく。正しい場所に近いほど高い点（2〜4人。足りない席は CPU）",
  howToPlay: ["さいしょに顔が少しだけ見えます。よくおぼえてね。", "顔がきえたら、上に出たパーツ（目・まゆ・はな・くち）を、あったと思うところにタッチしておきます。", "ぜんぶおいたら答えあわせ。ずれが小さいほど高い点（100点まん点）。顔はみんな同じ。"],
  rounds: 2,
  min: 0,
  max: 100,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 45, 85),
});
