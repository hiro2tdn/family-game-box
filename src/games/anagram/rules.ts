import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { wordsOfLength } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";

/** ならべかえことば：ばらばらになったひらがなを、正しいじゅんにタッチしてことばにする */
export const TIME = 45;
export interface AnagramQ {
  word: string;
  kind: string;
  /** ならんでいる文字（シードでまぜた順） */
  letters: string[];
}
export function questionsOf(seed: number, count = 30): AnagramQ[] {
  const rand = seededRandom(seed);
  const short = shuffled(wordsOfLength(3, 3), rand);
  const long = shuffled(wordsOfLength(4, 5), rand);
  return Array.from({ length: count }, (_, i) => {
    const w = i < 3 ? short[i % short.length] : i % 2 ? long[i % long.length] : short[i % short.length];
    let letters = shuffled([...w.word], rand);
    // そのままの順にならないように
    if (letters.join("") === w.word) letters = [...letters.slice(1), letters[0]];
    return { word: w.word, kind: w.kind, letters };
  });
}
export const rules = challengeRules({
  id: "anagram",
  name: "ならべかえことば",
  category: "words",
  description: "ばらばらのひらがなをならべかえて、ことばを作る。たくさん作れた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [`ばらばらになった文字を、ことばになるじゅんにタッチしてね。ヒントになかま（たべもの・どうぶつなど）が出ます。`, `できたら1点で次のことばへ。まちがえたら、そのことばのはじめからやりなおし。時間は${TIME}びょう。問題はみんな同じ。`],
  rounds: 2,
  min: 0,
  max: 30,
  unit: "こ",
  cpuScore: (rand) => randInt(rand, 4, 10),
});
