import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * ジュースつぎ：スマホの右の端を下げると、ピッチャーからジュースが出る（深く傾けるほど勢いよく）。
 * コップの線ぴったりで「できた！」。線とのずれ（コップの高さの％）が点（少ないほどよい）。あふれたら OVERFLOW 点。
 * 傾きを戻しても、少しのあいだは流れが残る（すぐには止まらない）
 */
export const TIME = 12;
export const ROUNDS = 3;
export const OVERFLOW = 40;
/** これより浅い傾き（度）では出ない／この傾きで一番勢いよく出る */
export const START_DEG = 6;
export const FULL_DEG = 30;
/** 流れが傾きに追いつくまでの時間（秒）：戻しても少し流れつづける */
export const LAG = 0.3;

export interface Cup {
  /** 線の高さ（コップの高さの％） */
  target: number;
  /** コップの大きさ（0 小・1 中・2 大）：小さいほど早くたまる */
  size: number;
  /** ジュースの種類（色） */
  juice: number;
}

/** コップの大きさごとの、一番勢いよく出たときのたまる速さ（％／秒） */
export const RATES = [48, 34, 24];
export const SIZE_NAMES = ["小さい", "ふつうの", "大きい"];
export const JUICES = [
  { name: "オレンジ", color: "#f59a23" },
  { name: "ぶどう", color: "#8a4fc4" },
  { name: "りんご", color: "#f2c94c" },
  { name: "いちご", color: "#ec5a7a" },
];

/** ラウンドのコップ（seed で決まる。どの画面でも同じ）。線は 50〜85％ */
export function cupOf(seed: number): Cup {
  const rand = seededRandom(seed);
  return { target: randInt(rand, 10, 17) * 5, size: randInt(rand, 0, 2), juice: randInt(rand, 0, JUICES.length - 1) };
}

/** 傾き（右の端が下がると正の度）から、出る勢い（0〜1） */
export function pourOf(gamma: number): number {
  const f = (gamma - START_DEG) / (FULL_DEG - START_DEG);
  return Math.max(0, Math.min(1, f)) ** 1.5;
}

/** たまった量（％）から点。あふれたら OVERFLOW */
export const scoreOf = (cup: Cup, level: number): number => (level > 100 ? OVERFLOW : Math.min(OVERFLOW, Math.abs(level - cup.target)));

export const rules = challengeRules({
  id: "juice",
  name: "ジュースつぎ",
  description: "スマホを傾けてジュースを注ぎ、コップの線ぴったりで止める。あふれたら大失敗",
  category: "action",
  howToPlay: [
    "スマホを水平に持って、右の端を下げるとジュースが出ます。深く傾けるほど勢いよく出るよ。線ぴったりになったら「できた！」。",
    `線とのずれが点になります（少ないほどよい）。あふれたら${OVERFLOW}点。傾きを戻しても少しのあいだ流れるので、早めに戻してね。コップの大きさで、たまる速さが違います。`,
    "傾きセンサーが使えないときは、画面を指で右に引っぱると傾けたことになります。画面の自動回転はオフにしておくと遊びやすいです。",
  ],
  rounds: ROUNDS,
  min: 0,
  max: OVERFLOW,
  lowerWins: true,
  unit: "点",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => (rand() < 0.1 ? OVERFLOW : rand() * 8),
});
