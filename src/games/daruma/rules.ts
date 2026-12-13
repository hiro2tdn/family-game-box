import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * だるまさんがころんだ：スマホを前に傾けている（奥の端を下げている）間だけ進む。深く傾けるほど速い。
 * 傾きは、始めたときの持ち方からの差で見る（どんな角度で持っていてもよい）。
 * おにがふりむいている間は、スマホをぴたっと止める：ふりむいて GRACE 秒たったときに前へ傾けたままか、
 * そこから STILL_DEG 度より動いたら、スタートへ戻される。20秒でゴールまで（100）。ゴールしたら、残り時間×5 がボーナス
 */
export const TIME = 20;
export const GOAL = 100;
export const SPEED = 14;
/** おにが後ろを向いている時間と、ふりむいている時間を交互に（シードで決まる） */
export function scheduleOf(seed: number): { from: number; to: number }[] {
  const rand = seededRandom(seed);
  const looks: { from: number; to: number }[] = [];
  let t = 1.5 + rand() * 2;
  while (t < TIME) {
    const len = 1.1 + rand() * 1.2;
    looks.push({ from: t, to: t + len });
    t += len + 0.9 + rand() * 2.6;
  }
  return looks;
}
/** ふりむく少し前に「ころんだ」の合図が出る */
export const WARN = 0.55;
/** 前へこれだけ（度）傾けると歩き出し、FULL_DEG で一番速い */
export const WALK_DEG = 5;
export const FULL_DEG = 20;
/** ふりむいてから止まるまでの猶予（秒）と、そのあと動いてよい傾きの幅（度） */
export const GRACE = 0.3;
export const STILL_DEG = 4;

/** 前への傾き（度。始めの持ち方から奥の端が下がった分）から、進む速さ（0〜1） */
export function walkOf(lean: number): number {
  return Math.max(0, Math.min(1, (lean - WALK_DEG) / (FULL_DEG - WALK_DEG)));
}
export const rules = challengeRules({
  id: "daruma",
  name: "だるまさんがころんだ",
  description: "スマホを前に傾けて進み、おにがふりむいたらぴたっと止まる。動いたらスタートへ。早くゴールした人の勝ち",
  category: "classic",
  howToPlay: [
    "スマホを持って、奥の端を下げる（前に傾ける）と進みます。深く傾けるほど速いよ。始めたときの持ち方がまっすぐです。",
    "おにがふりむいている間（目が見えている間）は、スマホをまっすぐに戻して、ぴたっと止めてね。前に傾けたままだったり、少しでも動いたりしたら、スタートに戻されます。「…ころんだ！」が出たら、すぐ戻そう。",
    `${TIME}秒で進んだところが点。ゴールしたら、残り時間のボーナスがつきます。`,
    "傾きセンサーが使えないときは、画面を指で上に引っぱると前に傾けたことになります。",
  ],
  rounds: 2,
  min: 0,
  max: GOAL + TIME * 5,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 55, 125),
});
