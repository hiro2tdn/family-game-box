import { roundsRules } from "../../platform/kit/rounds";

/**
 * まわしどり：みんな6まいの手札を持つ。毎回1まいえらんで自分の前におき、のこりの手札をとなりの人にわたす。
 * 6回で手札がなくなったら、集めたカードの組み合わせで点
 */
export const KINDS = ["りんご", "ほし", "ケーキ", "はな"] as const;
/** 共通の絵（Pictures）の番号 */
export const KIND_PICS = [2, 4, 13, 7];
export const HAND = 6;
export interface DraftExtra {
  hands: number[][];
  taken: number[][];
}
const count = (xs: number[], k: number) => xs.filter((x) => x === k).length;
/** 集めたカードの点：りんご2まいで5点・ほし1まい2点・ケーキ3まいで10点・はなはいちばん多い人に6点（同じ数ならみんな3点） */
export function scoreAll(taken: number[][]): number[] {
  const hana = taken.map((t) => count(t, 3));
  const top = Math.max(...hana);
  const tops = hana.filter((h) => h === top).length;
  return taken.map((t, i) => Math.floor(count(t, 0) / 2) * 5 + count(t, 1) * 2 + Math.floor(count(t, 2) / 3) * 10 + (top > 0 && hana[i] === top ? (tops === 1 ? 6 : 3) : 0));
}

export const rules = roundsRules<DraftExtra>({
  id: "draft",
  minSeats: 3,
  name: "まわしどり",
  category: "cards",
  description: "手札から1まいとって、のこりをとなりにわたす。りんご・ほし・ケーキ・はなを上手に集めて点をかせぐ（3〜4人。足りない席は CPU）",
  howToPlay: [
    "みんな6まいの手札を持っています。毎回1まいえらんで自分のものにし、のこりの手札はとなりの人にわたします。",
    "点：りんご2まいで5点／ほし1まいで2点／ケーキ3まいで10点／はなはいちばん多く集めた人に6点（同じ数なら3点ずつ）。",
    "点は集めたらすぐ数えます。6回で点の多い人の勝ち。",
  ],
  rounds: HAND,
  unit: "点",
  init: (n, rand) => ({ hands: Array.from({ length: n }, () => Array.from({ length: HAND }, () => Math.floor(rand() * 4))), taken: Array.from({ length: n }, () => []) }),
  choices: (s, seat) => [...new Set(s.extra.hands[seat])].sort(),
  resolve: (s, picks) => {
    const ks = picks.map(Number);
    const left = s.extra.hands.map((h, i) => {
      const at = h.indexOf(ks[i]);
      return h.filter((_x, k) => k !== at);
    });
    const n = left.length;
    const hands = left.map((_h, i) => left[(i - 1 + n) % n]);
    const taken = s.extra.taken.map((t, i) => [...t, ks[i]]);
    const before = scoreAll(s.extra.taken);
    const after = scoreAll(taken);
    return { points: after.map((x, i) => x - before[i]), extra: { hands, taken }, note: "手札をとなりへわたした" };
  },
  // CPU：とったら点がいちばんふえるカード（同じならばらばら）
  cpuPick: (s, seat, rand) => {
    const opts = [...new Set(s.extra.hands[seat])];
    let best = opts[0];
    let bestV = -Infinity;
    for (const k of opts) {
      const t = s.extra.taken.map((x, i) => (i === seat ? [...x, k] : x));
      const mine = s.extra.taken[seat];
      // まだそろっていない組を少し高く見る
      const near = (k === 0 && count(mine, 0) % 2 === 1) || (k === 2 && count(mine, 2) % 3 >= 1) ? 3 : 0;
      const v = scoreAll(t)[seat] + near + rand();
      if (v > bestV) {
        bestV = v;
        best = k;
      }
    }
    return best;
  },
});
