import { roundsRules } from "../../platform/kit/rounds";
import { randInt } from "../../platform/kit/cpu";

/** ひとりだけの数：1〜8 をえらぶ。ほかの人とかぶらなかったら、その数が点。かぶったら0点 */
export const MAX = 8;
export const rules = roundsRules({
  id: "unique",
  minSeats: 3,
  name: "ひとりだけの数",
  description: "1〜8の数をえらぶ。だれともかぶらなければ、その数だけ点が入る。大きい数はかぶりやすい？（3〜4人。足りない席は CPU）",
  category: "mind",
  howToPlay: [`1〜${MAX}の数を1つえらびます。`, "ほかのだれともかぶらなかった人は、えらんだ数がそのまま点。かぶった人は0点です。", "6回やって、点の多い人の勝ち。"],
  rounds: 6,
  unit: "点",
  choices: () => Array.from({ length: MAX }, (_, i) => i + 1),
  resolve: (_s, picks) => {
    const nums = picks.map(Number);
    const points = nums.map((n) => (nums.filter((m) => m === n).length === 1 ? n : 0));
    const dup = [...new Set(nums.filter((n) => nums.filter((m) => m === n).length > 1))];
    return { points, note: dup.length ? `${dup.join("・")} がかぶりました` : "だれもかぶりませんでした" };
  },
  cpuPick: (_s, _p, rand) => (rand() < 0.6 ? randInt(rand, 4, MAX) : randInt(rand, 1, MAX)),
});
