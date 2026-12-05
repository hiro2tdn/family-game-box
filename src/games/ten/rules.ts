import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** 10をつくろう：ならんだ数から、たして10になる2つをえらぶ。えらんだ2つはきえて、新しい数が出てくる */
export const TIME = 40;
export const CELLS = 12;
/** 出てくる数のならび（シードで決まる。みんな同じ） */
export function streamOf(seed: number, count = 400): number[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, () => 1 + Math.floor(rand() * 9));
}
export const rules = challengeRules({
  id: "ten",
  name: "10をつくろう",
  category: "brain",
  description: "ならんだ数から、たして10になる2つをどんどんえらぶ。たくさん作れた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: ["たして10になる2つの数を、じゅんにタッチしてね（1と9、2と8、3と7、4と6、5と5）。", `できたら1点。2つはきえて、新しい数が出てきます。10にならなかったら1点へります。時間は${TIME}びょう。出てくる数はみんな同じ。`],
  rounds: 2,
  min: -40,
  max: 80,
  unit: "こ",
  cpuScore: (rand) => randInt(rand, 9, 18),
});
