import { pickBest } from "../../platform/kit/cpu";
import { roundsRules } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";

/**
 * じゃんけんカード：みんなグー・チョキ・パーのカードを3枚ずつ持っている。毎回お宝（★1〜3）が出て、同時に1枚出す。
 * 勝った手を出した人がお宝をもらう。あいこなら、お宝は次に持ちこし。使ったカードは戻らないので、残りを数えて読み合う
 */
export const HANDS = ["gu", "choki", "pa"] as const;
export type Hand = (typeof HANDS)[number];
export const HAND_NAMES: Record<Hand, string> = { gu: "グー", choki: "チョキ", pa: "パー" };
/** 1人が持つ、それぞれの手のカード */
export const EACH = 3;
/** お宝（★の数）。シードで並べかえる */
export const PRIZES = [1, 1, 1, 2, 2, 2, 3, 3, 3];
/** a が b に勝つか */
export const beats = (a: Hand, b: Hand) => (a === "gu" && b === "choki") || (a === "choki" && b === "pa") || (a === "pa" && b === "gu");

export interface RpsExtra {
  /** 席ごとの残りのカード（グー・チョキ・パーの順） */
  left: number[][];
  prizes: number[];
  /** あいこで持ちこしたお宝 */
  carry: number;
}

export const rules = roundsRules<RpsExtra>({
  id: "rpscards",
  name: "じゃんけんカード",
  category: "mind",
  description: "グー・チョキ・パーのカード3枚ずつで、お宝をかけてじゃんけん。使ったカードは戻らないので、相手の残りを読もう",
  howToPlay: [
    `みんなグー・チョキ・パーのカードを${EACH}枚ずつ持っています。みんなの残りのカードは、いつでも見られます。`,
    "毎回お宝（★1〜3）が1つ出ます。みんな同時にカードを1枚出し、勝った手を出した人がお宝をもらいます。",
    "あいこ（みんな同じ手、または3つの手がそろった）なら、お宝は次のお宝に足されます。最後のあいこのお宝は、だれのものにもなりません。",
    `使ったカードは戻りません。${PRIZES.length}回やって、★の多い人の勝ち。`,
  ],
  rounds: PRIZES.length,
  unit: "★",
  init: (n, rand) => ({ left: Array.from({ length: n }, () => HANDS.map(() => EACH)), prizes: shuffled(PRIZES, rand), carry: 0 }),
  // この先の点数カードは隠す（今のラウンドまで）
  view: (s) => ({ ...s.extra, prizes: s.extra.prizes.map((v, r) => (r <= s.round ? v : 0)) }),
  choices: (s, seat) => HANDS.filter((_, k) => s.extra.left[seat][k] > 0),
  resolve: (s, picks) => {
    const hands = picks.map(String) as Hand[];
    const left = s.extra.left.map((l, i) => l.map((n, k) => (HANDS[k] === hands[i] ? n - 1 : n)));
    const prize = s.extra.prizes[s.round] + s.extra.carry;
    const kinds = [...new Set(hands)];
    if (kinds.length !== 2) {
      const lastRound = s.round + 1 >= s.rounds;
      return { points: hands.map(() => 0), extra: { ...s.extra, left, carry: lastRound ? 0 : prize }, note: lastRound ? "あいこ" : `あいこ。★${prize}は次に持ちこし` };
    }
    const win = beats(kinds[0], kinds[1]) ? kinds[0] : kinds[1];
    return { points: hands.map((h) => (h === win ? prize : 0)), extra: { ...s.extra, left, carry: 0 }, note: `${HAND_NAMES[win]}の勝ち！ ★${prize}` };
  },
  // CPU：ほかの人の残りのカードから、それぞれの手が出る見こみを考え、勝ちやすい手を選ぶ（少しばらつかせる）
  cpuPick: (s, seat, rand) => {
    const mine = HANDS.filter((_, k) => s.extra.left[seat][k] > 0);
    const others = s.extra.left.filter((_, i) => i !== seat);
    const chance = (h: Hand) =>
      others.reduce((sum, l) => {
        const total = l.reduce((a, b) => a + b, 0) || 1;
        return sum + HANDS.reduce((x, o, k) => x + (beats(h, o) ? l[k] : beats(o, h) ? -l[k] : 0), 0) / total;
      }, 0);
    // 残りの多い手は後でも使えるので、少しだけ先に使う
    return pickBest(mine, (h) => chance(h) + s.extra.left[seat][HANDS.indexOf(h)] * 0.05 + rand() * 0.6, rand);
  },
});
