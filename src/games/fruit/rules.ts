import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** フルーツキャッチ：上から落ちてくるくだものを、かごでうける。いがぐりはさける */
export const TIME = 25;
export interface Drop {
  at: number;
  x: number;
  kind: number;
  speed: number;
}
/** kind：0〜2 はくだもの（1点）、3 はいがぐり（−2点） */
export function dropsOf(seed: number): Drop[] {
  const rand = seededRandom(seed);
  const out: Drop[] = [];
  for (let at = 0.4; at < TIME - 1.5; at += 0.45 + rand() * 0.55) {
    out.push({ at, x: 0.08 + rand() * 0.84, kind: rand() < 0.2 ? 3 : Math.floor(rand() * 3), speed: 0.45 + rand() * 0.25 + at * 0.012 });
  }
  return out;
}
export const rules = challengeRules({
  id: "fruit",
  name: "フルーツキャッチ",
  description: "上から落ちてくるくだものを、かごでうける。いがぐりはさけてね（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: ["画面を指でなぞると、かごが左右に動きます。", `くだものをうけると1点、いがぐりをうけると2点へります。時間は${TIME}びょう。落ちてくる順番はみんな同じ。`],
  rounds: 2,
  min: -60,
  max: 100,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 14, 28),
});
