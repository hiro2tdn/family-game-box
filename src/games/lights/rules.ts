import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { neighborsOf, type GridSize } from "../../platform/kit/grid";
import { seededRandom, shuffled } from "../../platform/random";

/** ライトけし：おすと、そのマスと上下左右のライトが入れかわる。ぜんぶ消せたら次の問題 */
export const TIME = 60;
export const G: GridSize = { cols: 4, rows: 4 };
/** マス i をおしたあとのライト */
export function press(lights: boolean[], i: number): boolean[] {
  const next = [...lights];
  for (const j of [i, ...neighborsOf(G, i)]) next[j] = !next[j];
  return next;
}
/** 問題：消えた状態から、ちがうマスを何回かおして作る（だから必ず消せる。おした数が少ないほどかんたん） */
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
  name: "ライトけし",
  description: "マスをおすと、そのマスと上下左右のライトがつく・消える。ぜんぶ消すパズルを、時間内にたくさんとく（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: ["マスをおすと、そのマスと上下左右のライトが入れかわります（ついていたら消える、消えていたらつく）。", `ライトをぜんぶ消せたら1点で、次の問題へ。${TIME}びょうでといた数が点。問題はみんな同じ。`],
  rounds: 2,
  min: 0,
  max: 20,
  unit: "もん",
  cpuScore: (rand) => randInt(rand, 2, 5),
});
