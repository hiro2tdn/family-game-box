import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/**
 * そーっと運ぶ：お盆の上の積み木のタワーを、スマホを水平に保って倒さないようにする。
 * スマホの右の端を下げるとタワーは右へ、左の端を下げると左へかたむく。かたむくほど、もっとかたむこうとする（すぐ直す）。
 * ときどき風が吹いてタワーを押す（だんだん強く）。積み木は BLOCK_EVERY 秒ごとに増えて、倒れやすくなる。
 * 倒れずにいた秒が点（多いほどよい。最後まで倒れなければ TIME 秒）
 */
export const TIME = 30;
export const ROUNDS = 2;
/** この傾き（度）で一番強く押す */
export const FULL_DEG = 18;
export const FIRST_BLOCKS = 3;
export const MAX_BLOCKS = 7;
export const BLOCK_EVERY = 6;

export interface Gust {
  /** 吹き始め（秒）と長さ（秒） */
  at: number;
  len: number;
  /** 強さ（右へ押すと正） */
  power: number;
}

/** ラウンドの風（seed で決まる。どの画面でも同じ）。だんだん強くなる */
export function gustsOf(seed: number): Gust[] {
  const rand = seededRandom(seed);
  const out: Gust[] = [];
  let t = 1.5 + rand();
  while (t < TIME) {
    const len = 0.8 + rand() * 0.8;
    const power = (0.35 + 0.85 * (t / TIME)) * (0.6 + 0.4 * rand()) * (rand() < 0.5 ? -1 : 1);
    out.push({ at: t, len, power });
    t += len + 0.8 + rand() * 1.6;
  }
  return out;
}

export const windAt = (gusts: Gust[], t: number): number => gusts.find((g) => t >= g.at && t < g.at + g.len)?.power ?? 0;

export const blocksAt = (t: number): number => Math.min(MAX_BLOCKS, FIRST_BLOCKS + Math.floor(t / BLOCK_EVERY));

export interface Tower {
  /** かたむき（-1〜1。どちらかが 1 をこえたら倒れる） */
  x: number;
  v: number;
}

/** タワーを dt 秒すすめる。push はスマホの傾き（-1〜1。右の端が下がると正） */
export function stepTower(w: Tower, push: number, wind: number, blocks: number, dt: number): Tower {
  const fall = 1 + 0.2 * (blocks - FIRST_BLOCKS);
  const a = fall * w.x + 3.2 * push + 2 * wind - 1.2 * w.v;
  const v = w.v + a * dt;
  return { x: w.x + v * dt, v };
}

export const pushOf = (gamma: number): number => Math.max(-1, Math.min(1, gamma / FULL_DEG));

export const rules = challengeRules({
  id: "carry",
  name: "そーっと運ぶ",
  description: "お盆の積み木を倒さないように、スマホを水平に保つ。風にも負けずに長く持ちこたえた人の勝ち",
  category: "action",
  howToPlay: [
    "スマホを水平に持ってね。右の端を下げるとタワーは右へ、左の端を下げると左へかたむきます。かたむいたら反対側を少し下げて、まっすぐに戻そう。",
    `ときどき風が吹いてタワーを押します（矢印の向き）。積み木は${BLOCK_EVERY}秒ごとに増えて、だんだん倒れやすくなるよ。倒れずにいた秒が点（最後まで倒れなければ${TIME}秒）。`,
    "傾きセンサーが使えないときは、画面を指で左右に引っぱると傾けたことになります。画面の自動回転はオフにしておくと遊びやすいです。",
  ],
  rounds: ROUNDS,
  min: 0,
  max: TIME,
  unit: "秒",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => 8 + rand() * 22,
});
