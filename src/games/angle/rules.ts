import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * ぴったり角度：スマホの上の端を起こして（机に置いた水平が 0°、縦に立てると 90°）、お題の角度に合わせる。
 * お題の幅（±TOLERANCE）の中に HOLD 秒いつづけたらクリア。かかった秒が点（少ないほどよい）。時間切れは TIME 秒。
 * 3回めは、お題がゆっくり動く（ついていく）
 */
export const TIME = 15;
export const HOLD = 1;
export const TOLERANCE = 3;
export const ROUNDS = 3;
/** 動くお題の、ゆれの大きさ（度）と1往復の秒 */
export const SWING = 12;
export const SWING_PERIOD = 5;

export interface AngleTask {
  /** お題の真ん中（度） */
  base: number;
  /** 動くか（3回め） */
  moving: boolean;
}

/** ラウンドのお題（seed で決まる。どの画面でも同じ）。15〜75°（5°きざみ）。動くお題は 30〜60° を中心にゆれる */
export function taskOf(seed: number, round: number): AngleTask {
  const rand = seededRandom(seed);
  const moving = round >= ROUNDS - 1;
  return { base: moving ? randInt(rand, 6, 12) * 5 : randInt(rand, 3, 15) * 5, moving };
}

/** t 秒のときのお題の角度 */
export const targetAt = (task: AngleTask, t: number): number =>
  task.moving ? task.base + SWING * Math.sin((2 * Math.PI * t) / SWING_PERIOD) : task.base;

/** 傾き（beta）から角度（0〜90°） */
export const angleOf = (beta: number): number => Math.max(0, Math.min(90, beta));

export const rules = challengeRules({
  id: "angle",
  name: "ぴったり角度",
  description: "スマホをゆっくり起こして、お題の角度にぴったり合わせる。早く合わせた人の勝ち",
  category: "action",
  howToPlay: [
    `スマホの上の端をゆっくり起こして、お題の角度に合わせてね。机に置いた水平が0°、縦に立てると90°。緑の幅の中で${HOLD}秒止まるとクリア。`,
    `かかった秒が点になります（${TIME}秒で時間切れ）。3回めは、お題がゆっくり動くので、ついていってね。`,
    "傾きセンサーが使えないときは、画面を指で上に引っぱると起こしたことになります。",
  ],
  rounds: ROUNDS,
  min: 0,
  max: TIME,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(2),
  cpuScore: (rand) => 1.5 + rand() * 4,
});
