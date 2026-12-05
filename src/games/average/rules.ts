import { roundsRules } from "../../platform/kit/rounds";
import { randInt } from "../../platform/kit/cpu";

/** まんなか当て：0〜20の数をえらぶ。みんなの平均の「半分」にいちばん近い人の勝ち */
export const MAX = 20;
export const targetOf = (picks: number[]) => picks.reduce((a, b) => a + b, 0) / picks.length / 2;

export const rules = roundsRules({
  id: "average",
  minSeats: 3,
  name: "まんなか当て",
  description: "0〜20の数をえらぶ。みんなの数の平均の、さらに半分にいちばん近い人が点をもらう読みあい（3〜4人。足りない席は CPU）",
  category: "mind",
  howToPlay: [`0〜${MAX}の数を1つえらびます。`, "みんなの数の平均を出して、その半分が「当たりの数」。当たりの数にいちばん近い人に1点（同じくらい近い人がいれば、その人たちみんなに1点）。", "みんなが何をえらびそうか、読みあいましょう。5回で点の多い人の勝ち。"],
  rounds: 5,
  unit: "点",
  choices: () => Array.from({ length: MAX + 1 }, (_, i) => i),
  resolve: (_s, picks) => {
    const nums = picks.map(Number);
    const target = targetOf(nums);
    const best = Math.min(...nums.map((n) => Math.abs(n - target)));
    return { points: nums.map((n) => (Math.abs(n - target) === best ? 1 : 0)), note: `当たりの数は ${Math.round(target * 10) / 10}` };
  },
  // CPU：前の当たりの数のまわりか、はじめは 3〜8
  cpuPick: (s, _p, rand) => {
    const last = s.history[s.history.length - 1];
    if (!last) return randInt(rand, 3, 8);
    const t = targetOf(last.picks.map(Number));
    return Math.max(0, Math.min(MAX, Math.round(t * (0.6 + rand() * 0.6))));
  },
});
