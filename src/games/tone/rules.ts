import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** おとあてクイズ：2つの音をきいて、高い方をえらぶ。だんだん音の差が小さくなる */
export const TIME = 40;
export interface ToneQ {
  a: number;
  b: number;
}
export function questionsOf(seed: number, count = 40): ToneQ[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const base = 330 + rand() * 330;
    // 半音の数（はじめは大きくちがう → だんだん近い）
    const semis = Math.max(1, 7 - Math.floor(i / 3));
    const hi = base * Math.pow(2, semis / 12);
    return rand() < 0.5 ? { a: Math.round(base), b: Math.round(hi) } : { a: Math.round(hi), b: Math.round(base) };
  });
}
export const rules = challengeRules({
  id: "tone",
  name: "おとあてクイズ",
  category: "brain",
  description: "2つの音をきいて、高い方をえらぶ。だんだん近い音になる。たくさん当てた人の勝ち（2〜4人。足りない席は CPU。音が出ます）",
  howToPlay: ["「ポーン、ポーン」と2つの音が鳴ります。高かった方（1つめか2つめ）をえらんでね。「もう一回」でききなおせます。", `正解は1点、まちがいは1点へります。時間は${TIME}びょう。音はみんな同じ。スマホの音を出してね。`],
  rounds: 2,
  min: -40,
  max: 40,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 5, 11),
});
