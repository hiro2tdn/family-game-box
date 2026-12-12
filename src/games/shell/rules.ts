import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/**
 * どのカード？：絵の見えている3枚のカードが裏返されて、まぜられる。
 * 最後に「〇〇はどれ？」と言われたカードを当てる。5回、だんだん速く・多く（どの画面でも同じ）
 */
export const GAMES = 5;
export const CARDS = 3;
/** 使う絵の数（共通の絵 PICTURES の先頭から。rules.ts は React を読まないので数だけ持つ。tests で PICTURES の数と合うか確かめる） */
export const PICTURE_COUNT = 18;
export interface ShellGame {
  /** カード k の絵（PICTURES の番号） */
  pics: number[];
  swaps: [number, number][];
  /** 1回の入れかえの時間（ミリ秒） */
  ms: number;
  /** 最後に当てるカード */
  target: number;
}
export function gamesOf(seed: number): ShellGame[] {
  const rand = seededRandom(seed);
  return Array.from({ length: GAMES }, (_, g) => {
    const pics = shuffled(Array.from({ length: PICTURE_COUNT }, (_, i) => i), rand).slice(0, CARDS);
    const n = 4 + g * 2;
    const swaps: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const a = Math.floor(rand() * CARDS);
      const b = (a + 1 + Math.floor(rand() * (CARDS - 1))) % CARDS;
      swaps.push([a, b]);
    }
    return { pics, swaps, ms: Math.max(260, 560 - g * 70), target: Math.floor(rand() * CARDS) };
  });
}
/** 入れかえたあとの、カードごとの場所（場所の番号） */
export function finalSpots(g: ShellGame): number[] {
  return Array.from({ length: CARDS }, (_, k) => {
    let at = k;
    for (const [a, b] of g.swaps) at = at === a ? b : at === b ? a : at;
    return at;
  });
}
export const rules = challengeRules({
  id: "shell",
  name: "どのカード？",
  description: "絵の見えた3枚のカードが裏返されて、まぜられる。最後に言われたカードがどこにあるか当てよう",
  category: "brain",
  howToPlay: [
    "3枚のカードの絵を覚えてね。裏返してまぜたあと「〇〇はどれ？」と聞かれるので、そのカードをタッチ。",
    `どのカードを聞かれるかは最後まで分からないので、全部のカードを目で追ってね。${GAMES}回やって、当たった数が点。だんだん速くなります。`,
  ],
  rounds: 2,
  min: 0,
  max: GAMES,
  unit: "回",
  cpuScore: (rand) => randInt(rand, 1, 4),
});
