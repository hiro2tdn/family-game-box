import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { neighborsOf } from "../../platform/kit/grid";
import { seededRandom } from "../../platform/random";

/** 15パズル：1〜15 の札を、空いたところへすべらせて、順番に並べる */
export const G = { cols: 4, rows: 4 };
const N = G.cols * G.rows;
export const TIME = 120;
/** 問題：そろった形から、空いたところを決まった回数だけ動かしてまぜる（だから必ずとける） */
export function puzzleOf(seed: number, moves = 30): number[] {
  const rand = seededRandom(seed);
  const b = Array.from({ length: N }, (_, i) => (i + 1) % N);
  let hole = N - 1;
  let prev = -1;
  for (let k = 0; k < moves; k++) {
    const ns = neighborsOf(G, hole).filter((n) => n !== prev);
    const n = ns[Math.floor(rand() * ns.length)];
    [b[hole], b[n]] = [b[n], b[hole]];
    prev = hole;
    hole = n;
  }
  if (b.every((v, i) => v === (i + 1) % N)) return puzzleOf(seed + 1, moves);
  return b;
}
export const solved = (b: number[]) => b.every((v, i) => v === (i + 1) % N);
/** 空いたところと同じ行か列の札をタッチすると、その間の札がまとめて1つずつすべる。動かせないときは null */
export function slideTo(b: number[], at: number): number[] | null {
  const hole = b.indexOf(0);
  const [hr, hc, r, c] = [Math.floor(hole / G.cols), hole % G.cols, Math.floor(at / G.cols), at % G.cols];
  if (at === hole || (hr !== r && hc !== c)) return null;
  const step = hr === r ? (c > hc ? 1 : -1) : c > hc || r > hr ? G.cols : -G.cols;
  const next = b.slice();
  for (let i = hole; i !== at; i += step) next[i] = next[i + step];
  next[at] = 0;
  return next;
}
export const rules = challengeRules({
  id: "slide",
  name: "15パズル",
  category: "classic",
  description: "1〜15 の札をすべらせて、順番に並べる。早くそろえた人の勝ち",
  howToPlay: ["空いたところと同じ行か列の札をタッチすると、空いたところへすべって動きます（間の札もまとめて動きます）。", `上の左から 1・2・3・4、5〜8、9〜12、13〜15 と並べたらできあがり。かかった時間が点（少ないほどよい）。${TIME}秒でできなければ${TIME + 30}秒。問題はみんな同じ。`],
  rounds: 2,
  min: 0,
  max: TIME + 30,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => randInt(rand, 40, 120),
});
