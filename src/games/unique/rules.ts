import { roundsRules } from "../../platform/kit/rounds";
import { randInt } from "../../platform/kit/cpu";

/** 一人だけの数：1〜8 を選ぶ。ほかの人とかぶらなかったら、その数が点。かぶったら0点 */
export const MAX = 8;
export const rules = roundsRules({
  id: "unique",
  minSeats: 3,
  name: "一人だけの数",
  description: "1〜8の数を選ぶ。だれともかぶらなければ、その数だけ点が入る。大きい数はかぶりやすい？",
  category: "mind",
  howToPlay: [`1〜${MAX}の数を1つ選びます。`, "ほかのだれともかぶらなかった人は、選んだ数がそのまま点。かぶった人は0点です。", "6回やって、点の多い人の勝ち。"],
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
