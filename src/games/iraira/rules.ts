import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/**
 * そーっと迷路：スマホを傾けて点を動かし、うねった細い道を、はみ出さずに下のスタートから上のゴールまで進む。
 * 点は傾けた向きに、傾けた分の速さで動く（勢いはつかない。傾きを戻すと止まる）。
 * 道からはみ出すと「ビリッ」として、最後に通った曲がり角（チェックポイント）に戻る。ゴールまでの秒が点（少ないほどよい）。
 * ラウンドが進むと道が細くなる
 */
export const TIME = 40;
export const ROUNDS = 3;
/** 遊ぶところの大きさ（点の動く範囲。絵も同じ大きさ） */
export const FIELD = { w: 300, h: 400 };
/** 点の半径と、道の半分の幅（ラウンドごと） */
export const DOT = 7;
export const HALF_WIDTH = [24, 20, 16];
/** この傾き（度）で一番速い。これより浅い傾きでは動かない */
export const FULL_DEG = 15;
export const DEAD_DEG = 2;
export const SPEED = 110;
/** はみ出したあと動けない秒 */
export const STUN = 0.6;
/** 道の曲がり角の数（スタートとゴールを含む） */
export const POINTS = 7;

export interface Point {
  x: number;
  y: number;
}

/** ラウンドの道（seed で決まる。どの画面でも同じ）。下（スタート）から上（ゴール）へ */
export function pathOf(seed: number): Point[] {
  const rand = seededRandom(seed);
  const top = 30;
  const bottom = FIELD.h - 46;
  const out: Point[] = [];
  let x = FIELD.w / 2;
  for (let i = 0; i < POINTS; i++) {
    const y = bottom - ((bottom - top) * i) / (POINTS - 1);
    if (i > 0) {
      const lo = Math.max(45, x - 150);
      const hi = Math.min(FIELD.w - 45, x + 150);
      // 前の角から少なくとも 60 は横にずらす（まっすぐな道ばかりにしない）
      let nx = lo + rand() * (hi - lo);
      for (let k = 0; k < 4 && Math.abs(nx - x) < 60; k++) nx = lo + rand() * (hi - lo);
      x = nx;
    }
    out.push({ x, y });
  }
  return out;
}

/** 道の上で一番近いところ：道からの距離と、スタートから道にそって何番目の角を過ぎたか（seg）と、ゴールまでの残り */
export function nearest(path: Point[], p: Point): { dist: number; seg: number; left: number } {
  let best = { dist: Infinity, seg: 0, left: 0 };
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const q = { x: a.x + u * dx, y: a.y + u * dy };
    const dist = Math.hypot(p.x - q.x, p.y - q.y);
    if (dist < best.dist) {
      let left = Math.hypot(b.x - q.x, b.y - q.y);
      for (let j = i + 1; j + 1 < path.length; j++) left += Math.hypot(path[j + 1].x - path[j].x, path[j + 1].y - path[j].y);
      best = { dist, seg: i, left };
    }
  }
  return best;
}

/** 傾き（度）から動く速さ（-1〜1） */
export function speedOf(deg: number): number {
  const a = Math.abs(deg);
  if (a < DEAD_DEG) return 0;
  return Math.sign(deg) * Math.min(1, (a - DEAD_DEG) / (FULL_DEG - DEAD_DEG));
}

/** はみ出したか */
export const outOf = (path: Point[], p: Point, round: number): boolean => nearest(path, p).dist > HALF_WIDTH[Math.min(round, HALF_WIDTH.length - 1)] - DOT;

export const rules = challengeRules({
  id: "iraira",
  name: "そーっと迷路",
  description: "スマホを傾けて点を動かし、細い道をはみ出さずにゴールまで進む。早くゴールした人の勝ち",
  category: "action",
  howToPlay: [
    "スマホを水平に持って、傾けた向きに点が動きます（傾けるほど速い。戻すと止まる）。下のスタートから、上のゴールまで進んでね。",
    `道からはみ出すと「ビリッ」として、最後に通った曲がり角に戻ります。ゴールまでの秒が点（少ないほどよい。${TIME}秒で時間切れ）。ラウンドが進むと道が細くなるよ。`,
    "傾きセンサーが使えないときは、画面を指で引っぱると、その向きに傾けたことになります。画面の自動回転はオフにしておくと遊びやすいです。",
  ],
  rounds: ROUNDS,
  min: 0,
  max: TIME,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(1),
  cpuScore: (rand, round) => 9 + round * 3 + rand() * 10,
});
