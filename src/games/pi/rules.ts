import { challengeRules } from "../../platform/kit/challenge";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { BLOCK, blockOf, DIGITS, STEPS } from "./digits";

/**
 * 円周率どこまで：円周率の続きの5桁を、2つから選ぶ。まちがえるまで、それぞれのペースで進む（時間の制限はない）。
 * 正しく進んだ桁の数が点。毎回「3.」のすぐあとから始めるので、くり返すうちに覚える
 */

/** はじめの設定：違う桁の数（1〜5） */
export const DIFFER = 1;

export interface Choice {
  options: [string, string];
  /** 正しい方（0 か 1） */
  answer: 0 | 1;
}

/** にせの5桁：正しい5桁から、ちょうど differ 桁だけ違う数字にする（どの桁が違うかはシードで決まる） */
function fakeOf(step: number, differ: number, rand: () => number): string {
  const digits = [...blockOf(step)];
  const places = shuffled(digits.map((_, i) => i), rand).slice(0, differ);
  for (const i of places) digits[i] = String((Number(digits[i]) + 1 + Math.floor(rand() * 9)) % 10);
  return digits.join("");
}

/** そのゲームの step 番目の二択（みんな同じ。シードで決まる） */
export function choiceOf(seed: number, step: number, differ: number): Choice {
  const rand = seededRandom(mixSeed(seed, step + 1));
  const answer = rand() < 0.5 ? 0 : 1;
  const right = blockOf(step);
  const fake = fakeOf(step, differ, rand);
  return { options: answer === 0 ? [right, fake] : [fake, right], answer };
}

export const rules = challengeRules({
  id: "pi",
  name: "円周率どこまで",
  description: "円周率の続きの5桁を、2つから選んで進む。まちがえずに、どこまで行けるかな",
  category: "deduce",
  howToPlay: [
    "3.14159… の続きを、5桁ずつ2つから選びます。",
    "まちがえるまで、自分のペースで続けられます。時間の制限はありません。",
    "まちがえたら正しい数字が出ます。覚えて、もう一度挑戦しよう。",
  ],
  rounds: 1,
  solo: true,
  option: { legend: "正解と違う桁の数（少ないほど難しい）", choices: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n}桁` })), initial: DIFFER },
  min: 0,
  max: DIGITS,
  unit: "桁",
  cpuScore: (rand) => {
    let step = 0;
    while (step < STEPS && rand() < 0.75) step++;
    return step * BLOCK;
  },
});
