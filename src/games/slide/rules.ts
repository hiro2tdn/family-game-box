import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { neighborsOf } from "../../platform/kit/grid";
import { seededRandom } from "../../platform/random";

/** スライドパズル：1〜8 の札を、あいたところへすべらせて、じゅんばんにならべる */
export const G = { cols: 3, rows: 3 };
export const TIME = 90;
/** 問題：そろった形から、あいたところを決まった回数だけ動かしてまぜる（だから必ずとける） */
export function puzzleOf(seed: number, moves = 40): number[] {
  const rand = seededRandom(seed);
  const b = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  let hole = 8;
  let prev = -1;
  for (let k = 0; k < moves; k++) {
    const ns = neighborsOf(G, hole).filter((n) => n !== prev);
    const n = ns[Math.floor(rand() * ns.length)];
    [b[hole], b[n]] = [b[n], b[hole]];
    prev = hole;
    hole = n;
  }
  if (b.every((v, i) => v === (i + 1) % 9)) return puzzleOf(seed + 1, moves);
  return b;
}
export const solved = (b: number[]) => b.every((v, i) => v === (i + 1) % 9);
export const rules = challengeRules({
  id: "slide",
  name: "スライドパズル",
  category: "brain",
  description: "1〜8 の札をすべらせて、じゅんばんにならべる。はやくそろえた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: ["あいたところのとなりの札をタッチすると、すべって動きます。", `上の左から 1・2・3、4・5・6、7・8 とならべたらできあがり。かかった時間が点（少ないほどよい）。${TIME}びょうでできなければ${TIME + 30}びょう。問題はみんな同じ。`],
  rounds: 2,
  min: 0,
  max: TIME + 30,
  lowerWins: true,
  unit: "びょう",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => randInt(rand, 25, 80),
});
