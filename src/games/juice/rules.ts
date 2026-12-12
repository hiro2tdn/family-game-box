import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * ジュースつぎ：スマホの右の端を下げると、ピッチャーからジュースが出る（深く傾けるほど勢いよく）。
 * コップの線ぴったりで「できた！」。線とのずれ（コップの高さの％）が点（少ないほどよい）。あふれたら OVERFLOW 点。
 * 傾きを戻しても、少しのあいだは流れが残る（すぐには止まらない）。
 * ラウンドごとにコップが変わる：1回目 まっすぐなコップ／2回目 上が広いグラス（下の方は早く、上の方はゆっくりたまる）／
 * 3回目 炭酸（勢いよく注ぐと泡が立つ。泡ごとあふれたら失敗。点は泡の下のジュースで数える）
 */
export const TIME = 12;
export const ROUNDS = 3;
export const OVERFLOW = 40;
/** これより浅い傾き（度）では出ない／この傾きで一番勢いよく出る */
export const START_DEG = 6;
export const FULL_DEG = 30;
/** 流れが傾きに追いつくまでの時間（秒）：戻しても少し流れつづける */
export const LAG = 0.3;
/** 上が広いグラスの、底の幅（口の幅を 1 として） */
export const TAPER = 0.5;
/** 炭酸の泡：一番勢いよく注いだときに増える速さ（％／秒）と、消えていく速さ（秒） */
export const FOAM_GAIN = 32;
export const FOAM_TAU = 0.9;

/** コップの形：0 まっすぐ・1 上が広いグラス・2 炭酸（まっすぐ） */
export type CupKind = 0 | 1 | 2;

export interface Cup {
  /** 線の高さ（コップの高さの％） */
  target: number;
  /** コップの大きさ（0 小・1 中・2 大）：小さいほど早くたまる */
  size: number;
  /** ジュースの種類（色） */
  juice: number;
  kind: CupKind;
}

/** コップの大きさごとの、一番勢いよく出たときのたまる速さ（コップの量の％／秒） */
export const RATES = [48, 34, 24];
export const SIZE_NAMES = ["小さい", "ふつうの", "大きい"];
export const JUICES = [
  { name: "オレンジ", color: "#f59a23", light: "#ffc56b" },
  { name: "ぶどう", color: "#8a4fc4", light: "#b98ae6" },
  { name: "りんご", color: "#e8b923", light: "#f8dc78" },
  { name: "いちご", color: "#ec5a7a", light: "#f79bb0" },
];
export const KIND_NAMES = ["コップ", "グラス", "コップ"];
/** ラウンドごとのひとこと（遊ぶ前に読む） */
export const KIND_TIPS = ["まずは、まっすぐなコップ", "上が広いグラス：下の方は早くたまるよ", "炭酸：勢いよく注ぐと泡があふれるよ"];

/** ラウンドのコップ（seed で決まる。どの画面でも同じ）。線は 50〜85％。形はラウンドで決まる */
export function cupOf(seed: number, round = 0): Cup {
  const rand = seededRandom(seed);
  const kind = (round % 3) as CupKind;
  return { target: randInt(rand, 10, 17) * 5, size: randInt(rand, 0, 2), juice: randInt(rand, 0, JUICES.length - 1), kind };
}

/** 飲み物の名前（例「オレンジジュース」「オレンジソーダ」） */
export const drinkName = (cup: Cup): string => `${JUICES[cup.juice].name}${cup.kind === 2 ? "ソーダ" : "ジュース"}`;

/** 傾き（右の端が下がると正の度）から、出る勢い（0〜1） */
export function pourOf(gamma: number): number {
  const f = (gamma - START_DEG) / (FULL_DEG - START_DEG);
  return Math.max(0, Math.min(1, f)) ** 1.5;
}

/** 入った量（コップの量の％）から、ジュースの高さ（コップの高さの％）。上が広いグラスは、下の方ほど早く高くなる */
export function heightOf(cup: Cup, volume: number): number {
  if (cup.kind !== 1 || volume <= 0) return volume;
  const r = TAPER;
  // 高さ h（0〜1）までの量は r·h + (1−r)·h²/2。全部で (1+r)/2
  const v = (volume / 100) * ((1 + r) / 2);
  return ((-r + Math.sqrt(r * r + 2 * (1 - r) * v)) / (1 - r)) * 100;
}

export interface Pour {
  /** 今の流れの勢い（0〜1） */
  flow: number;
  /** 入った量（コップの量の％） */
  volume: number;
  /** 泡の高さ（コップの高さの％。炭酸だけ） */
  foam: number;
}

export const EMPTY: Pour = { flow: 0, volume: 0, foam: 0 };

/** dt 秒すすめる。gamma は傾き（度） */
export function stepPour(cup: Cup, p: Pour, gamma: number, dt: number): Pour {
  let flow = p.flow + (pourOf(gamma) - p.flow) * Math.min(1, dt / LAG);
  if (flow < 0.005) flow = 0;
  const volume = p.volume + flow * RATES[cup.size] * dt;
  const foam = cup.kind === 2 ? Math.max(0, p.foam + (flow * FOAM_GAIN - p.foam / FOAM_TAU) * dt) : 0;
  return { flow, volume, foam };
}

/** 泡までふくめた一番上の高さ（％）。100 をこえたらあふれ */
export const topOf = (cup: Cup, p: Pour): number => heightOf(cup, p.volume) + p.foam;
export const overflowed = (cup: Cup, p: Pour): boolean => topOf(cup, p) > 100;

/** 点：線とジュース（泡の下）の高さのずれ。あふれたら OVERFLOW */
export const scoreOf = (cup: Cup, p: Pour): number => (overflowed(cup, p) ? OVERFLOW : Math.min(OVERFLOW, Math.abs(heightOf(cup, p.volume) - cup.target)));

/** 点のほめ言葉（あふれていないとき） */
export function ratingOf(score: number): string {
  if (score < 1) return "ぴったり！";
  if (score < 3) return "おしい！";
  if (score < 8) return "まあまあ";
  return "ずれた…";
}

export const rules = challengeRules({
  id: "juice",
  name: "ジュースつぎ",
  description: "スマホを傾けてジュースを注ぎ、コップの線ぴったりで止める。あふれたら大失敗",
  category: "action",
  howToPlay: [
    "スマホを水平に持って、右の端を下げるとジュースが出ます。深く傾けるほど勢いよく出るよ。線ぴったりになったら「できた！」。",
    `線とのずれが点になります（少ないほどよい）。あふれたら${OVERFLOW}点。傾きを戻しても少しのあいだ流れるので、早めに戻してね。コップの大きさで、たまる速さが違います。`,
    "2回目は上が広いグラス（下の方は早く、上の方はゆっくりたまる）。3回目は炭酸で、勢いよく注ぐと泡が立ちます。泡ごとあふれたら失敗。点は泡の下のジュースで数えます。",
    "傾きセンサーが使えないときは、画面を指で右に引っぱると傾けたことになります。画面の自動回転はオフにしておくと遊びやすいです。",
  ],
  rounds: ROUNDS,
  min: 0,
  max: OVERFLOW,
  lowerWins: true,
  unit: "点",
  format: (v) => v.toFixed(1),
  cpuScore: (rand, round) => (rand() < 0.08 + round * 0.04 ? OVERFLOW : rand() * 8),
});
