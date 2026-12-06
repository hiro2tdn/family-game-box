import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { wordsOfLength } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";

/** 並べかえ言葉：ばらばらになったひらがなを、正しいじゅんにタッチして言葉にする */
export const TIME = 45;
export interface AnagramQ {
  word: string;
  kind: string;
  /** 並んでいる文字（シードでまぜた順） */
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
  name: "並べかえ言葉",
  category: "words",
  description: "ばらばらのひらがなを並べかえて、言葉を作る。たくさん作れた人の勝ち",
  howToPlay: [`ばらばらになった文字を、言葉になるじゅんにタッチしてね。ヒントに仲間（食べもの・動物など）が出ます。`, `できたら1点で次の言葉へ。間違えたら、その言葉の最初からやりなおし。時間は${TIME}秒。問題はみんな同じ。`],
  rounds: 2,
  min: 0,
  max: 30,
  unit: "個",
  cpuScore: (rand) => randInt(rand, 4, 10),
});
