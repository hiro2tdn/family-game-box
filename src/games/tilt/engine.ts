import type { ApplyResult, GameResult } from "../../platform/types";
import type { Bump, Course, Level, Point, TiltAction, TiltOptions, TiltState } from "./types";

// ---------------------------------------------------------------------------
// 大きさと動き（コースの横の幅を 1 とする）
// ---------------------------------------------------------------------------

/** コースの縦の長さ（横は 1） */
export const HEIGHT = 1.5;
/** ボールの半径 */
export const BALL_R = 0.03;
/** ゴールの穴の半径 */
export const GOAL_R = 0.048;
/** 落とし穴の半径 */
export const TRAP_R = 0.04;
/** これより速いと、ゴールの穴の上を通りすぎる（ふちで跳ねる） */
export const CAPTURE_SPEED = 1;
/** いっぱいに傾けたときの加速 */
export const TILT_ACCEL = 1.7;
/** 坂の強さ（坂の傾き × これ が加速） */
export const SLOPE = 6;
/**
 * ころがる抵抗（1秒あたりに減る速さの割合）。小さめにして勢いが残るようにする：
 * 坂を下ると速くなり、登ると遅くなって押しもどされ、くぼみではゆらゆらする
 */
export const FRICTION = 0.3;
export const MAX_SPEED = 1.6;
/** かべではね返るときに残る速さ */
export const BOUNCE = 0.45;
/** 何度傾けたら「いっぱい」か */
export const FULL_TILT_DEG = 25;
/** 穴のまわりの、すり鉢のくぼみ */
const FUNNEL = { r: 0.04, h: -0.008 };

export const LEVELS: { value: Level; label: string }[] = [
  { value: "easy", label: "やさしい" },
  { value: "normal", label: "ふつう" },
  { value: "hard", label: "むずかしい" },
];
const LEVEL_SPEC: Record<Level, { bumps: number; height: number; traps: number }> = {
  easy: { bumps: 6, height: 0.65, traps: 1 },
  normal: { bumps: 8, height: 1, traps: 3 },
  hard: { bumps: 10, height: 1.2, traps: 5 },
};

/**
 * 坂のいちばん急な所の強さが、いっぱいに傾けたときの何倍になるか → 高さ÷半径。
 * なだらかな丸い山のいちばん急な所の傾きは、高さ÷半径の約0.61倍
 */
const steepness = (ratio: number) => (ratio * TILT_ACCEL) / (SLOPE * 0.607);
export const clampLevel = (l: unknown): Level => (l === "easy" || l === "normal" || l === "hard" ? l : "normal");

/** 人の呼び名の既定値（部屋で入れた名前がないときに使う。部屋の既定の名前と同じ並び） */
export const HUMAN_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];

// ---------------------------------------------------------------------------
// 乱数（シードから決まる。どの端末でも同じコースになる）
// ---------------------------------------------------------------------------

function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    let t = (a = (a + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------------------------------------------------------------------------
// コースを作る
// ---------------------------------------------------------------------------

/**
 * コースを作る。スタートからゴールまで、傾ければ登れる坂だけを通って行けるコースになるまで作り直す
 */
export function makeCourse(seed: number, level: Level): Course {
  const key = `${seed}:${level}`;
  const hit = courseCache.get(key);
  if (hit) return hit;
  let c = buildCourse(seed, level, 0);
  for (let i = 1; i < 30 && !reachable(c); i++) c = buildCourse(seed, level, i);
  // 対局は履歴から何度も作り直すので、同じコースは覚えておく
  if (courseCache.size > 20) courseCache.clear();
  courseCache.set(key, c);
  return c;
}
const courseCache = new Map<string, Course>();

/** スタートからゴールまで、傾ければ登れる所（落とし穴の上は除く）だけを通って行けるか */
export function reachable(c: Course): boolean {
  const step = 0.02;
  const cols = Math.round(1 / step);
  const rows = Math.round(HEIGHT / step);
  const ok = (i: number, j: number) => {
    const x = (i + 0.5) * step;
    const y = (j + 0.5) * step;
    const s = slopeAt(c, x, y);
    if (Math.hypot(s.x, s.y) * SLOPE > TILT_ACCEL * 0.85) return false;
    return !c.traps.some((t) => Math.hypot(x - t.x, y - t.y) < TRAP_R + BALL_R);
  };
  const cell = (p: Point) => [Math.min(cols - 1, Math.floor(p.x / step)), Math.min(rows - 1, Math.floor(p.y / step))];
  const [si, sj] = cell(c.start);
  const [gi, gj] = cell(c.goal);
  const seen = new Set<number>([sj * cols + si]);
  const queue = [[si, sj]];
  while (queue.length) {
    const [i, j] = queue.shift()!;
    if (Math.abs(i - gi) <= 1 && Math.abs(j - gj) <= 1) return true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= cols || b >= rows || seen.has(b * cols + a) || !ok(a, b)) continue;
      seen.add(b * cols + a);
      queue.push([a, b]);
    }
  }
  return false;
}

function buildCourse(seed: number, level: Level, attempt: number): Course {
  const rand = rng((seed ^ 0x5bd1e995) + attempt * 7919);
  const spec = LEVEL_SPEC[level];
  const start = { x: 0.5, y: HEIGHT - 0.1 };
  const goal = { x: 0.2 + rand() * 0.6, y: 0.13 };
  const bumps: Bump[] = [];
  for (let tries = 0; bumps.length < spec.bumps && tries < 500; tries++) {
    const b: Bump = {
      x: 0.05 + rand() * 0.9,
      y: 0.2 + rand() * (HEIGHT - 0.45),
      r: 0.1 + rand() * 0.1,
      h: 0,
    };
    // 山が6割、くぼみが4割。
    // 山は、傾けるだけで登れるもの〜勢いをつけないと登れないもの（いっぱいに傾けた力の0.6〜1.5倍）。
    // くぼみは、入ると速くなってゆらゆらするが、傾ければ必ず抜け出せる（0.45〜0.8倍）
    b.h = rand() < 0.6 ? steepness((0.6 + rand() * 0.9) * spec.height) * b.r : -steepness(0.45 + rand() * 0.35) * b.r;
    if (dist(b, start) < 0.15 || dist(b, goal) < 0.13) continue;
    if (bumps.some((o) => dist(o, b) < (o.r + b.r) * 0.8)) continue;
    bumps.push(b);
  }
  // むずかしいでは、ゴールのそばに小さな山を置いて、まっすぐ入りにくくする
  if (level === "hard") bumps.push({ x: goal.x + (goal.x < 0.5 ? 0.12 : -0.12), y: goal.y + 0.1, r: 0.07, h: 0.035 });
  const traps: Point[] = [];
  for (let tries = 0; traps.length < spec.traps && tries < 500; tries++) {
    const t = { x: 0.08 + rand() * 0.84, y: 0.25 + rand() * (HEIGHT - 0.55) };
    if (dist(t, start) < 0.2 || dist(t, goal) < (level === "hard" ? 0.1 : 0.14)) continue;
    if (traps.some((o) => dist(o, t) < 0.16)) continue;
    traps.push(t);
  }
  return { start, goal, bumps, traps };
}

// ---------------------------------------------------------------------------
// 高さと坂
// ---------------------------------------------------------------------------

function holes(c: Course): Bump[] {
  return [c.goal, ...c.traps].map((p) => ({ ...p, ...FUNNEL }));
}

/** その場所の高さ */
export function heightAt(c: Course, x: number, y: number): number {
  let h = 0;
  for (const b of [...c.bumps, ...holes(c)]) {
    const d2 = (x - b.x) ** 2 + (y - b.y) ** 2;
    h += b.h * Math.exp(-d2 / (2 * b.r * b.r));
  }
  return h;
}

/** その場所の坂の向きと強さ（高くなる向き） */
export function slopeAt(c: Course, x: number, y: number): Point {
  let gx = 0;
  let gy = 0;
  for (const b of [...c.bumps, ...holes(c)]) {
    const dx = x - b.x;
    const dy = y - b.y;
    const e = b.h * Math.exp(-(dx * dx + dy * dy) / (2 * b.r * b.r));
    gx += (-dx / (b.r * b.r)) * e;
    gy += (-dy / (b.r * b.r)) * e;
  }
  return { x: gx, y: gy };
}

// ---------------------------------------------------------------------------
// ボールを動かす（画面で、1コマごとに呼ぶ）
// ---------------------------------------------------------------------------

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** 傾きの角度（度）から、傾き（-1〜1）にする */
export function tiltFromAngles(beta: number, gamma: number): Point {
  const c = (v: number) => Math.max(-1, Math.min(1, v / FULL_TILT_DEG));
  return { x: c(gamma), y: c(beta) };
}

/**
 * ボールを dt 秒すすめる。tilt は傾き（-1〜1。x は右が下がると正、y は手前が下がると正）。
 * 穴に入ったら goal か trap を返す
 */
export function stepBall(c: Course, b: Ball, tilt: Point, dt: number): { ball: Ball; fell: "goal" | "trap" | null } {
  const s = slopeAt(c, b.x, b.y);
  let vx = b.vx + (tilt.x * TILT_ACCEL - s.x * SLOPE) * dt;
  let vy = b.vy + (tilt.y * TILT_ACCEL - s.y * SLOPE) * dt;
  const keep = Math.max(0, 1 - FRICTION * dt);
  vx *= keep;
  vy *= keep;
  const sp = Math.hypot(vx, vy);
  if (sp > MAX_SPEED) {
    vx *= MAX_SPEED / sp;
    vy *= MAX_SPEED / sp;
  }
  let x = b.x + vx * dt;
  let y = b.y + vy * dt;
  // かべ
  if (x < BALL_R) [x, vx] = [BALL_R, Math.abs(vx) * BOUNCE];
  if (x > 1 - BALL_R) [x, vx] = [1 - BALL_R, -Math.abs(vx) * BOUNCE];
  if (y < BALL_R) [y, vy] = [BALL_R, Math.abs(vy) * BOUNCE];
  if (y > HEIGHT - BALL_R) [y, vy] = [HEIGHT - BALL_R, -Math.abs(vy) * BOUNCE];
  const ball = { x, y, vx, vy };
  // ボールの中心が穴の上に来たら落ちる。ゴールは速すぎると通りすぎる
  if (dist(ball, c.goal) < GOAL_R - BALL_R * 0.3 && Math.hypot(vx, vy) < CAPTURE_SPEED) return { ball, fell: "goal" };
  if (c.traps.some((t) => dist(ball, t) < TRAP_R - BALL_R * 0.2)) return { ball, fell: "trap" };
  return { ball, fell: null };
}

// ---------------------------------------------------------------------------
// ゲームの進め方
// ---------------------------------------------------------------------------

export const allReady = (s: TiltState) => s.ready.every((r) => r);

export function createInitialState(options: TiltOptions, seed: number, players: number, names: string[] = []): TiltState {
  const n = Math.max(1, Math.min(6, Math.round(players) || 1));
  const level = clampLevel(options?.level);
  const course = makeCourse(seed, level);
  return {
    names: Array.from({ length: n }, (_, i) => names[i] || HUMAN_NAMES[i]),
    level,
    course,
    ready: Array(n).fill(false),
    pos: Array.from({ length: n }, () => ({ ...course.start })),
    winner: null,
  };
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round = (v: number) => Math.round(v * 1000) / 1000;

export function applyAction(state: TiltState, action: TiltAction, player: number): ApplyResult<TiltState> {
  if (state.winner) return { ok: false, reason: "もう終わっています" };
  if (!(player >= 0 && player < state.ready.length)) return { ok: false, reason: "この対局の人ではありません" };
  switch (action?.type) {
    case "ready":
      return { ok: true, state: { ...state, ready: state.ready.map((r, i) => r || i === player) } };
    case "pos": {
      if (!allReady(state)) return { ok: false, reason: "まだスタートしていません" };
      if (!finite(action.x) || !finite(action.y)) return { ok: false, reason: "場所がおかしいです" };
      const p = { x: round(Math.max(0, Math.min(1, action.x))), y: round(Math.max(0, Math.min(HEIGHT, action.y))) };
      return { ok: true, state: { ...state, pos: state.pos.map((q, i) => (i === player ? p : q)) } };
    }
    case "goal": {
      if (!allReady(state)) return { ok: false, reason: "まだスタートしていません" };
      if (!finite(action.ms) || action.ms < 0) return { ok: false, reason: "タイムがおかしいです" };
      return {
        ok: true,
        state: {
          ...state,
          pos: state.pos.map((q, i) => (i === player ? { ...state.course.goal } : q)),
          winner: { seat: player, ms: Math.round(action.ms) },
        },
      };
    }
    default:
      return { ok: false, reason: "その操作はできません" };
  }
}

export const seconds = (ms: number) => (ms / 1000).toFixed(1);

export function getResult(s: TiltState): GameResult | null {
  if (!s.winner) return null;
  const { seat, ms } = s.winner;
  const reason = s.names.length > 1 ? `${s.names[seat]}が${seconds(ms)}秒で穴に入れた！` : `${seconds(ms)}秒でクリア！`;
  return { winner: seat, winners: [seat], reason };
}
