import { challengeRules } from "../../platform/kit/challenge";
import { mixSeed, seededRandom } from "../../platform/random";
import { BLOCK, blockOf, DIGITS, STEPS } from "./digits";

/**
 * 円周率どこまで：円周率の続きの5桁を、2つから選ぶ。まちがえるか時間切れで、そのラウンドは終わり。正しく進んだ桁の数が点。
 * 毎回「3.」のすぐあとから始めるので、くり返すうちに覚える
 */
/** 1問の時間（秒） */
export const LIMIT = 10;

export interface Choice {
  options: [string, string];
  /** 正しい方（0 か 1） */
  answer: 0 | 1;
}

/** にせの5桁：1桁だけ違う・隣どうしが入れかわる・少し先の本物の5桁、のどれか（正しい5桁とは必ず違う） */
function fakeOf(step: number, rand: () => number): string {
  const right = blockOf(step);
  const kind = rand();
  if (kind < 0.25) {
    const later = blockOf(step + 1 + Math.floor(rand() * 3));
    if (later.length === BLOCK && later !== right) return later;
  } else if (kind < 0.5) {
    const i = Math.floor(rand() * (BLOCK - 1));
    if (right[i] !== right[i + 1]) return right.slice(0, i) + right[i + 1] + right[i] + right.slice(i + 2);
  }
  const i = Math.floor(rand() * BLOCK);
  const digit = (Number(right[i]) + 1 + Math.floor(rand() * 9)) % 10;
  return right.slice(0, i) + digit + right.slice(i + 1);
}

/** そのラウンドの step 番目の二択（みんな同じ。シードで決まる） */
export function choiceOf(seed: number, step: number): Choice {
  const rand = seededRandom(mixSeed(seed, step + 1));
  const answer = rand() < 0.5 ? 0 : 1;
  const right = blockOf(step);
  const fake = fakeOf(step, rand);
  return { options: answer === 0 ? [right, fake] : [fake, right], answer };
}

export const rules = challengeRules({
  id: "pi",
  name: "円周率どこまで",
  description: "円周率の続きの5桁を、2つから選んで進む。まちがえずに、どこまで行けるかな",
  category: "deduce",
  howToPlay: [
    "3.14159… の続きを、5桁ずつ2つから選びます。",
    `まちがえるか、${LIMIT}秒たつと、そのラウンドは終わり。正しく進んだ桁の数が点になります。`,
    "正しい数字は、終わったときに出ます。次のラウンドも最初から始まるので、覚えて先へ進もう。",
  ],
  rounds: 3,
  min: 0,
  max: DIGITS,
  unit: "桁",
  cpuScore: (rand) => {
    let step = 0;
    while (step < STEPS && rand() < 0.75) step++;
    return step * BLOCK;
  },
});
