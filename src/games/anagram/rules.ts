import { eventSeed, raceRules } from "../../platform/kit/race";
import { wordsOfLength } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";

/**
 * 並べかえ言葉（早い者勝ち）：みんなの画面に同じばらばらのひらがなが出る。先に正しく並べた人に1点。
 * 間違えたらその言葉の最初からやりなおし（点はへらない）
 */
export const EVENTS = 10;
export const TIME_MS = 20000;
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
/** 回ごとの問題（3回目までは3文字） */
export const questionOf = (seed: number, event: number) => questionsOf(eventSeed(seed, event), 30)[event < 3 ? 0 : 3 + (event % 2)];
export const rules = raceRules({
  id: "anagram",
  name: "並べかえ言葉",
  category: "words",
  description: "みんなに同じばらばらのひらがなが出る。先に言葉に並べた人の勝ち",
  howToPlay: [
    "ばらばらになった文字を、言葉になるじゅんにタッチしてね。ヒントに仲間（食べもの・動物など）が出ます。",
    `先に正しく並べた人に1点。間違えたら、その言葉の最初からやりなおし（点はへりません）。${TIME_MS / 1000}秒でだれもできなければ次へ。`,
  ],
  events: EVENTS,
  timeoutMs: TIME_MS,
  penalty: 0,
  answers: 1,
  judge: () => true,
  cpuAnswer: (_s, _e, rand) => (rand() < 0.8 ? 0 : null),
});
