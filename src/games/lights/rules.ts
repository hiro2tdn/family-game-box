import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { neighborsOf, type GridSize } from "../../platform/kit/grid";
import { seededRandom, shuffled } from "../../platform/random";

/** ライト消し：押すと、そのマスと上下左右のライトが入れかわる。全部消せたら次の問題 */
export const TIME = 60;
export const G: GridSize = { cols: 4, rows: 4 };
/** マス i を押したあとのライト */
export function press(lights: boolean[], i: number): boolean[] {
  const next = [...lights];
  for (const j of [i, ...neighborsOf(G, i)]) next[j] = !next[j];
  return next;
}
/** 問題：消えた状態から、違うマスを何回かおして作る（だから必ず消せる。押した数が少ないほど簡単） */
export function puzzlesOf(seed: number, count = 20): boolean[][] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, k) => {
    let l = Array(G.cols * G.rows).fill(false) as boolean[];
    for (const i of shuffled(Array.from({ length: G.cols * G.rows }, (_, j) => j), rand).slice(0, Math.min(2 + k, 6))) l = press(l, i);
    return l;
  });
}
export const rules = challengeRules({
  id: "lights",
  name: "ライト消し",
  description: "マスを押すと、そのマスと上下左右のライトがつく・消える。全部消すパズルを、時間内にたくさんとく",
  category: "brain",
  howToPlay: ["マスを押すと、そのマスと上下左右のライトが入れかわります（ついていたら消える、消えていたらつく）。", `ライトを全部消せたら1点で、次の問題へ。${TIME}秒でといた数が点。問題はみんな同じ。`],
  rounds: 2,
  min: 0,
  max: 20,
  unit: "問",
  cpuScore: (rand) => randInt(rand, 2, 5),
});
