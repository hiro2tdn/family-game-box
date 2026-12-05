import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom, shuffled } from "../../platform/random";

/** けいさんバトル：30びょうのあいだに、たし算・ひき算・かけ算の答えをえらぶ */
export const TIME = 30;
export interface Quiz {
  text: string;
  answer: number;
  choices: number[];
}

/** 問題（シードで決まる。みんな同じ）。正解したら次、まちがえても次 */
export function quizzesOf(seed: number, count = 60): Quiz[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const kind = i < 8 ? Math.floor(rand() * 2) : Math.floor(rand() * 3);
    let a: number, b: number, text: string, answer: number;
    if (kind === 0) {
      a = randInt(rand, 2, 30);
      b = randInt(rand, 2, 30);
      text = `${a} ＋ ${b}`;
      answer = a + b;
    } else if (kind === 1) {
      a = randInt(rand, 10, 40);
      b = randInt(rand, 1, a);
      text = `${a} − ${b}`;
      answer = a - b;
    } else {
      a = randInt(rand, 2, 9);
      b = randInt(rand, 2, 9);
      text = `${a} × ${b}`;
      answer = a * b;
    }
    const wrong = new Set<number>();
    for (const d of shuffled([1, -1, 2, -2, 10, -10, 3], rand)) {
      if (wrong.size >= 2) break;
      if (answer + d >= 0) wrong.add(answer + d);
    }
    return { text, answer, choices: shuffled([answer, ...wrong], rand) };
  });
}

export const rules = challengeRules({
  id: "calc",
  name: "けいさんバトル",
  description: "30びょうのあいだに、計算の答えをどんどんえらぶ。正解の多い人の勝ち（2〜4人。足りない席は CPU）",
  category: "brain",
  howToPlay: [`出てきた計算の答えを、3つの中からえらんでね。正解は1点、まちがいは1点へります。時間は${TIME}びょう。`, "問題はみんな同じです。"],
  rounds: 2,
  min: -60,
  max: 60,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 9, 17),
});
