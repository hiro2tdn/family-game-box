import { randInt } from "../../platform/kit/cpu";
import { raceRules } from "../../platform/kit/race";
import { seededRandom, shuffled } from "../../platform/random";

/** 計算バトル：みんなに同じ問題が出て、3つの答えから一番早く正しいものを押した人に1点（早押し） */
export interface Quiz {
  text: string;
  answer: number;
  choices: number[];
}

/** 問題（シードで決まる。みんな同じ）。正解したら次、間違えても次 */
export function quizzesOf(seed: number, count = 60, from = 0): Quiz[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const kind = i + from < 3 ? Math.floor(rand() * 2) : Math.floor(rand() * 3);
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

/** できごと（問題）k の問題（eventSeed はそのできごとの種） */
export const quizOf = (eventSeed: number, event: number): Quiz => quizzesOf(eventSeed, 1, event)[0];
export const EVENTS = 12;

export const rules = raceRules({
  id: "calc",
  name: "計算バトル",
  description: "みんなに同じ計算の問題が出る。3つの答えから、一番早く正しい答えを押した人に1点。早押しバトル",
  category: "speed",
  howToPlay: ["計算の問題が出たら、3つの答えから正しいものをすばやく押してね。一番早く正しく押した人に1点。間違えたら1点へります。"],
  events: EVENTS,
  timeoutMs: 7000,
  answers: 3,
  judge: (seed, event, answer) => {
    const q = quizOf(seed, event);
    return q.choices[answer] === q.answer;
  },
  cpuAnswer: (seed, event, rand) => {
    const q = quizOf(seed, event);
    const r = rand();
    if (r < 0.7) return q.choices.indexOf(q.answer);
    if (r < 0.85) return (q.choices.indexOf(q.answer) + 1) % 3;
    return null;
  },
});
