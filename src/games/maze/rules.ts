import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { DIRS4, idxOf, inGrid, rcOf, type GridSize } from "../../platform/kit/grid";
import { seededRandom, shuffled } from "../../platform/random";

/** めいろきょうそう：左上から右下のゴールまで。時間内にいくつゴールできるか。めいろはみんな同じ */
export const TIME = 60;
export const SIZES: GridSize[] = [
  { cols: 5, rows: 6 },
  { cols: 6, rows: 8 },
  { cols: 7, rows: 9 },
  { cols: 8, rows: 10 },
  { cols: 8, rows: 10 },
  { cols: 8, rows: 10 },
];
export interface Maze extends GridSize {
  /** open[i] は、マス i から DIRS4 の方向へ進めるか */
  open: boolean[][];
}
/** 穴をほって作る、行き止まりのあるめいろ（どのマスもつながっている） */
export function makeMaze(g: GridSize, rand: () => number): Maze {
  const n = g.cols * g.rows;
  const open = Array.from({ length: n }, () => [false, false, false, false]);
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    const i = stack[stack.length - 1];
    const { r, c } = rcOf(g, i);
    const next = shuffled([0, 1, 2, 3], rand).find((d) => inGrid(g, r + DIRS4[d][0], c + DIRS4[d][1]) && !seen.has(idxOf(g, r + DIRS4[d][0], c + DIRS4[d][1])));
    if (next === undefined) {
      stack.pop();
      continue;
    }
    const j = idxOf(g, r + DIRS4[next][0], c + DIRS4[next][1]);
    open[i][next] = true;
    open[j][next ^ 1] = true;
    seen.add(j);
    stack.push(j);
  }
  return { ...g, open };
}
export function mazesOf(seed: number): Maze[] {
  const rand = seededRandom(seed);
  return SIZES.map((g) => makeMaze(g, rand));
}
export const rules = challengeRules({
  id: "maze",
  name: "めいろきょうそう",
  description: "めいろを、左上からゴールまで進む。時間内にたくさんゴールした人の勝ち（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: ["やじるしのボタンか、となりのマスをタッチして進みます。かべは通れません。", `右下のゴールに着いたら、次のめいろへ。${TIME}びょうでゴールした数が点（とちゅうまでの分も少しつきます）。めいろはみんな同じ。`],
  rounds: 2,
  min: 0,
  max: SIZES.length,
  unit: "こ",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => randInt(rand, 10, 35) / 10,
});
