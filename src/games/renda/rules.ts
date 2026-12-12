import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * 風船ふくらまし：連打で風船をふくらませ、割れる前に「ストップ」。大きさが点になる（割れたら0点）。
 * 1ラウンドに風船5個、制限時間20秒。風船の色で割れやすさが違う（割れる大きさはシードで決まり、みんな同じ）
 */
export const TIME = 20;
export const BALLOONS = 5;

export interface BalloonKind {
  name: string;
  /** 割れる大きさの範囲（この大きさになった瞬間に割れる） */
  min: number;
  max: number;
  fill: string;
  dark: string;
}

/** 赤は小さめで割れる、黄はふつう、青は大きくなる */
export const KINDS: BalloonKind[] = [
  { name: "赤", min: 10, max: 24, fill: "#f0605a", dark: "#a8322d" },
  { name: "黄", min: 16, max: 34, fill: "#f4c93c", dark: "#a8831a" },
  { name: "青", min: 24, max: 48, fill: "#4f9be8", dark: "#245f9e" },
];

export interface Balloon {
  kind: number;
  /** この大きさになったら割れる */
  limit: number;
}

/** ラウンドの風船の並び（seed で決まる。どの画面でも同じ） */
export function balloonsOf(seed: number): Balloon[] {
  const rand = seededRandom(seed);
  return Array.from({ length: BALLOONS }, () => {
    const kind = randInt(rand, 0, KINDS.length - 1);
    return { kind, limit: randInt(rand, KINDS[kind].min, KINDS[kind].max) };
  });
}

export const rules = challengeRules({
  id: "renda",
  name: "風船ふくらまし",
  description: "連打で風船をふくらませて、割れる前にストップ。大きいほど高い点",
  category: "action",
  howToPlay: [
    `「ふくらます」を連打して、割れる前に「ストップ」を押してね。大きさが点になるけど、割れたら0点。${TIME}秒で風船${BALLOONS}個。`,
    `色で割れやすさが違うよ。赤は${KINDS[0].min}〜${KINDS[0].max}、黄は${KINDS[1].min}〜${KINDS[1].max}、青は${KINDS[2].min}〜${KINDS[2].max}の大きさのどこかで割れる。`,
    "時間切れのときは、ふくらませている途中の風船もそのまま点になるよ。指を何本つかってもいいよ。",
  ],
  rounds: 2,
  min: 0,
  max: 300,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 45, 95),
});
