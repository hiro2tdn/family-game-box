import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** どのカップ？：ボールが入ったカップがまぜられる。どこに入っているか当てる。5回、だんだん速く・多く */
export const GAMES = 5;
export const CUPS = 3;
export interface ShellGame {
  ball: number;
  swaps: [number, number][];
  /** 1回の入れかえの時間（ミリ秒） */
  ms: number;
}
export function gamesOf(seed: number): ShellGame[] {
  const rand = seededRandom(seed);
  return Array.from({ length: GAMES }, (_, g) => {
    const n = 4 + g * 2;
    const swaps: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const a = Math.floor(rand() * CUPS);
      const b = (a + 1 + Math.floor(rand() * (CUPS - 1))) % CUPS;
      swaps.push([a, b]);
    }
    return { ball: Math.floor(rand() * CUPS), swaps, ms: Math.max(260, 560 - g * 70) };
  });
}
/** 入れかえたあとの、ボールのある場所（場所の番号） */
export function finalSpot(g: ShellGame): number {
  let at = g.ball;
  for (const [a, b] of g.swaps) at = at === a ? b : at === b ? a : at;
  return at;
}
export const rules = challengeRules({
  id: "shell",
  name: "どのカップ？",
  description: "ボールの入ったカップがまぜられる。目をはなさずに、どこにあるか当てよう（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: [`ボールの入ったカップを見ておいてね。まぜおわったら、ボールがあると思うカップをタッチ。`, `${GAMES}回やって、当たった数が点。だんだん速くなります。`],
  rounds: 2,
  min: 0,
  max: GAMES,
  unit: "回",
  cpuScore: (rand) => randInt(rand, 2, 4),
});
