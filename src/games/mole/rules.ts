import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** もぐらたたき：20びょうのあいだ、出てきたもぐらをたたく。ねこはたたかない */
export const TIME = 20;
export const HOLES = 9;
/** 何びょうごとに出てくるか・出ている時間 */
export const STEP = 0.62;
export const SHOW = 1.05;

export interface Pop {
  at: number;
  hole: number;
  cat: boolean;
}

/** 出てくる順番（シードで決まる。みんな同じ） */
export function popsOf(seed: number): Pop[] {
  const rand = seededRandom(seed);
  const pops: Pop[] = [];
  let last = -1;
  for (let at = 0.3; at < TIME - 0.5; at += STEP * (0.7 + rand() * 0.6)) {
    let hole = Math.floor(rand() * HOLES);
    if (hole === last) hole = (hole + 1 + Math.floor(rand() * (HOLES - 1))) % HOLES;
    last = hole;
    pops.push({ at, hole, cat: rand() < 0.18 });
  }
  return pops;
}

export const rules = challengeRules({
  id: "mole",
  name: "もぐらたたき",
  description: "あなから出てくるもぐらを、20びょうのあいだにたくさんたたく。ねこをたたくとへるよ（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: ["あなから出てきたもぐらをタップしてたたくと1点。ねこをたたくと1点へります。", `時間は${TIME}びょう。出てくる場所と順番は、みんな同じです。`],
  rounds: 2,
  min: -50,
  max: 100,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 14, 24),
});
