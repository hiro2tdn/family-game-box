import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/**
 * ヒット＆ブロー：かくれた3けたの数（0〜9、同じ数字は使わない）を当てる。
 * 数を出すと、「数字も場所も同じ（ヒット）」と「数字だけ同じ（ブロー）」の数が出る。少ない回数で当てた人の勝ち
 */
export const DIGITS = 3;
export const MAX_TRIES = 10;
export const answerOf = (seed: number) => shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], seededRandom(seed)).slice(0, DIGITS);
export function judge(answer: readonly number[], guess: readonly number[]): { hit: number; blow: number } {
  const hit = guess.filter((g, i) => answer[i] === g).length;
  const blow = guess.filter((g) => answer.includes(g)).length - hit;
  return { hit, blow };
}
export const rules = challengeRules({
  id: "hitblow",
  name: "ヒット＆ブロー",
  category: "classic",
  description: "かくれた3けたの数を、ヒットとブローをたよりに当てる。少ない回数で当てた人の勝ち",
  howToPlay: [
    `0〜9 の数字を${DIGITS}つ並べた数がかくれています（同じ数字はありません）。数字を${DIGITS}つ選んで「これ！」を押します。`,
    "ヒットは数字も場所も合っている数、ブローは数字は合っているけど場所が違う数です。",
    `当てるまでの回数が点（少ないほどよい）。${MAX_TRIES}回で当たらなければ${MAX_TRIES + 2}回。答えはみんな同じ。`,
  ],
  rounds: 2,
  min: 1,
  max: MAX_TRIES + 2,
  lowerWins: true,
  unit: "回",
  cpuScore: (rand) => randInt(rand, 4, 8),
});
