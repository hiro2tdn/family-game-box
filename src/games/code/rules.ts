import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/**
 * いろあてコード：かくれた4つの色のならび（6色から、同じ色は使わない）を当てる。
 * ならびを出すと、「色も場所も同じ」と「色だけ同じ」の数が出る。少ない回数で当てた人の勝ち
 */
export const PEGS = 4;
export const COLORS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8", "#8a5cc8"];
export const COLOR_NAMES = ["あか", "オレンジ", "きいろ", "みどり", "あお", "むらさき"];
export const MAX_TRIES = 10;
export const codeOf = (seed: number) => shuffled([0, 1, 2, 3, 4, 5], seededRandom(seed)).slice(0, PEGS);
export function judge(code: number[], guess: number[]): { exact: number; color: number } {
  const exact = guess.filter((g, i) => code[i] === g).length;
  const color = guess.filter((g) => code.includes(g)).length - exact;
  return { exact, color };
}
export const rules = challengeRules({
  id: "code",
  name: "いろあてコード",
  category: "brain",
  description: "かくれた4つの色のならびを、ヒントをたよりに当てる。少ない回数で当てた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `6色のうち4色が、きまったじゅんにかくれています（同じ色はありません）。色を4つえらんで「これ！」をおします。`,
    "●は色も場所も合っている数、○は色は合っているけど場所がちがう数です。",
    `当てるまでの回数が点（少ないほどよい）。${MAX_TRIES}回で当たらなければ${MAX_TRIES + 2}回。ならびはみんな同じ。`,
  ],
  rounds: 2,
  min: 1,
  max: MAX_TRIES + 2,
  lowerWins: true,
  unit: "回",
  cpuScore: (rand) => randInt(rand, 4, 8),
});
