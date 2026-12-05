import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/** どこにあった？：マスにならんだ絵をおぼえる。かくれたあと、言われた絵があった場所をタッチ */
export const STAGES = 6;
export const PICTURE_COUNT = 18;
export interface SpatialStage {
  size: number;
  /** マス → 絵（-1 は空き） */
  cells: number[];
  /** たずねる絵の順番（マスの番号） */
  asks: number[];
  /** おぼえる時間（ミリ秒） */
  ms: number;
}
export function stagesOf(seed: number): SpatialStage[] {
  const rand = seededRandom(seed);
  return Array.from({ length: STAGES }, (_, s) => {
    const size = s < 2 ? 3 : 4;
    const n = s < 2 ? 3 + s : 4 + Math.floor((s - 2) / 1.5);
    const where = shuffled(Array.from({ length: size * size }, (_, k) => k), rand).slice(0, n);
    const pics = shuffled(Array.from({ length: PICTURE_COUNT }, (_, k) => k), rand).slice(0, n);
    const cells = Array(size * size).fill(-1);
    where.forEach((c, k) => (cells[c] = pics[k]));
    return { size, cells, asks: shuffled(where, rand).slice(0, 2), ms: 2200 + n * 350 };
  });
}
export const rules = challengeRules({
  id: "spatial",
  name: "どこにあった？",
  description: "ならんだ絵の場所をおぼえて、かくれたあとに当てる。たくさん当てた人の勝ち（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: ["マスにならんだ絵を、よく見ておぼえてね。少しするとかくれます。", `上に出た絵があった場所をタッチ。1回に2つずつ、${STAGES}回やって、当たった数が点。`],
  rounds: 2,
  min: 0,
  max: STAGES * 2,
  unit: "こ",
  cpuScore: (rand) => randInt(rand, 5, 10),
});
