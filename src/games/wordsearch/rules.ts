import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { KANA, wordsOfLength } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";

/** ことばさがし：ひらがながならぶマスの中から、かくれたことばをさがす（よこは左から右、たては上から下） */
export const SIZE = 6;
export const TIME = 60;
export const COUNT = 5;
export interface Placed {
  word: string;
  cells: number[];
}
export interface Puzzle {
  grid: string[];
  words: Placed[];
}
export function puzzleOf(seed: number): Puzzle {
  const rand = seededRandom(seed);
  const grid: string[] = Array(SIZE * SIZE).fill("");
  const words: Placed[] = [];
  for (const w of shuffled(wordsOfLength(3, 5), rand)) {
    if (words.length >= COUNT) break;
    // 置ける場所をさがす（文字が重なるときは同じ文字ならよい）
    const spots: number[][] = [];
    for (const dir of [1, SIZE]) {
      for (let start = 0; start < SIZE * SIZE; start++) {
        const r = Math.floor(start / SIZE);
        const c = start % SIZE;
        if (dir === 1 && c + w.word.length > SIZE) continue;
        if (dir === SIZE && r + w.word.length > SIZE) continue;
        const cells = [...w.word].map((_x, k) => start + k * dir);
        if (cells.every((i, k) => grid[i] === "" || grid[i] === w.word[k])) spots.push(cells);
      }
    }
    if (!spots.length || words.some((p) => p.word === w.word)) continue;
    const cells = spots[Math.floor(rand() * spots.length)];
    cells.forEach((i, k) => (grid[i] = w.word[k]));
    words.push({ word: w.word, cells });
  }
  for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = KANA[Math.floor(rand() * KANA.length)];
  return { grid, words };
}
export const rules = challengeRules({
  id: "wordsearch",
  name: "ことばさがし",
  category: "words",
  description: "ひらがなのマスの中にかくれたことばを、時間内にさがす（2〜4人。足りない席は CPU）",
  howToPlay: [
    `${SIZE}×${SIZE} のマスに、${COUNT}つのことばがかくれています（よこは左から右、たては上から下）。下にさがすことばが出ます。`,
    "ことばのさいしょの文字と、さいごの文字をタッチすると見つけたことになります。",
    `見つけた数が点。${TIME}びょうでぜんぶ見つけたら、のこり時間（10びょうで1点）がボーナス。マスはみんな同じ。`,
  ],
  rounds: 2,
  min: 0,
  max: COUNT + TIME / 10,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 2, 6),
});
