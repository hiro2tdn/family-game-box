import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * みんなとおなじ：お題（「すきなくだもの」など）が出たら、4つの絵から1つえらぶ。
 * いちばん多くの人がえらんだものをえらんだ人に、同じものをえらんだ人の数だけ点（1人だけなら0点）
 */
export const PICTURE_COUNT = 18;
export const TOPICS = ["いちばんかわいいのは？", "いちばん大きいのは？", "旅行にもっていくなら？", "いちばんはやいのは？", "おうちにあったらうれしいのは？", "絵にかくなら？", "いちばん小さいのは？", "なかよくなりたいのは？"];
export interface TogetherExtra {
  /** ラウンドごとの4つの絵 */
  sets: number[][];
  topics: string[];
}
export const ROUNDS = 6;

export const rules = roundsRules<TogetherExtra>({
  id: "together",
  name: "みんなとおなじ",
  category: "mind",
  description: "お題に合う絵を4つの中から1つえらぶ。みんなと同じものをえらべたら点（2〜4人。足りない席は CPU）",
  howToPlay: [
    "お題が出たら、4つの絵から1つえらびます。正解はありません。みんながえらびそうなものを当てよう。",
    "いちばん多くの人がえらんだものをえらんだ人に、それをえらんだ人数分の点。1人だけのときは0点です。6回で点の多い人の勝ち。",
  ],
  rounds: ROUNDS,
  unit: "点",
  init: (_n, rand) => ({
    sets: Array.from({ length: ROUNDS }, () => shuffled(Array.from({ length: PICTURE_COUNT }, (_, k) => k), rand).slice(0, 4)),
    topics: shuffled(TOPICS, rand).slice(0, ROUNDS),
  }),
  choices: (s) => s.extra.sets[s.round],
  resolve: (_s, picks) => {
    const count = new Map<string, number>();
    picks.forEach((p) => count.set(String(p), (count.get(String(p)) ?? 0) + 1));
    const top = Math.max(...count.values());
    return {
      points: picks.map((p) => (top >= 2 && count.get(String(p)) === top ? top : 0)),
      note: top >= 2 ? `${top}人がそろった` : "みんなばらばら",
    };
  },
  // CPU：最初の2つのどちらか（ほかの CPU とそろいやすい）
  cpuPick: (s, _p, rand) => s.extra.sets[s.round][rand() < 0.6 ? 0 : Math.floor(rand() * 4)],
});
