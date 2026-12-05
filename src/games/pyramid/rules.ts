import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * ピラミッドけし：カードを7だんのピラミッドにならべる。上にカードがのっていないカードどうしで、たして13になる2まいをけす（13 はそれだけでけせる）。
 * 山札をめくって、めくったカードとも組み合わせられる
 */
export const ROWS = 7;
export const COUNT = (ROWS * (ROWS + 1)) / 2;
export const TIME = 90;
export const rankOf = (id: number) => cardOf(id).rank;
export function dealOf(seed: number): { pyramid: number[]; stock: number[] } {
  const deck = shuffledIds(52, seededRandom(seed));
  return { pyramid: deck.slice(0, COUNT), stock: deck.slice(COUNT) };
}
/** ピラミッドの番号 → だんと列 */
export const posOf = (i: number) => {
  let r = 0;
  while (((r + 1) * (r + 2)) / 2 <= i) r++;
  return { r, c: i - (r * (r + 1)) / 2 };
};
export const idxOf = (r: number, c: number) => (r * (r + 1)) / 2 + c;
/** 上にのっているカード（下のだんの2まい）がもうないか */
export const isFree = (removed: boolean[], i: number) => {
  const { r, c } = posOf(i);
  if (r === ROWS - 1) return true;
  return removed[idxOf(r + 1, c)] && removed[idxOf(r + 1, c + 1)];
};
export const rules = challengeRules({
  id: "pyramid",
  name: "ピラミッドけし",
  category: "cards",
  description: "ピラミッドにならんだカードから、たして13になる2まいをけしていく。たくさんけした人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "上にカードがのっていないカードを2まいえらび、たして13になったらけせます（K=13 は1まいでけせる。J=11・Q=12）。",
    "こまったら山札をめくります。めくったカードも組み合わせに使えます。",
    `${TIME}びょうでけしたまい数が点。ピラミッドをぜんぶけしたら、のこり時間（5びょうで1点）がボーナス。カードはみんな同じ。`,
  ],
  rounds: 2,
  min: 0,
  max: 52 + TIME / 5,
  unit: "まい",
  cpuScore: (rand) => randInt(rand, 6, 18),
});
