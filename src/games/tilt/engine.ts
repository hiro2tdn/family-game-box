import type { ApplyResult, GameResult } from "../../platform/types";
import type { Course, Level, Point, Shortcut, TiltAction, TiltOptions, TiltState } from "./types";

// ---------------------------------------------------------------------------
// 大きさと動き（コースの横の幅を 1 とする）
// ---------------------------------------------------------------------------

/** コースの縦の長さ（横は 1） */
export const HEIGHT = 1.5;
export const BALL_R = 0.028;
export const GOAL_R = 0.045;
/** いっぱいに傾けたときの加速 */
export const TILT_ACCEL = 1.5;
/** ころがる抵抗（1秒あたりに減る速さの割合） */
export const FRICTION = 0.8;
export const MAX_SPEED = 1.2;
/** これより速いと、ゴールの穴の上を通りすぎる */
export const CAPTURE_SPEED = 1;
/** 何度傾けたら「いっぱい」か */
export const FULL_TILT_DEG = 25;
/** 道のまん中の線の点の間隔 */
const STEP = 0.01;

export const LEVELS: { value: Level; label: string }[] = [
  { value: "easy", label: "やさしい" },
  { value: "normal", label: "ふつう" },
  { value: "hard", label: "むずかしい" },
];
/** 本道の道幅、横に行ったり来たりする回数、くねくねの強さ、近道の数 */
export const LEVEL_SPEC: Record<Level, { width: number; lanes: number; wobble: number; shortcuts: number }> = {
  easy: { width: 0.2, lanes: 4, wobble: 0.04, shortcuts: 3 },
  normal: { width: 0.14, lanes: 5, wobble: 0.06, shortcuts: 4 },
  hard: { width: 0.095, lanes: 6, wobble: 0.07, shortcuts: 5 },
};
/** 近道のいちばんせまい道幅 */
export const MIN_SHORTCUT_WIDTH = 0.04;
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

/** コースを作る（シードとむずかしさから決まる） */
export function makeCourse(seed: number, level: Level): Course {
  const key = `${seed}:${level}`;
  const hit = courseCache.get(key);
  if (hit) return hit;
  let c = buildCourse(seed, level, 0);
  for (let i = 1; i < 40 && !separated(c); i++) c = buildCourse(seed, level, i);
  c = { ...c, shortcuts: makeShortcuts(c, seed, level) };
  // 対局は履歴から何度も作り直すので、同じコースは覚えておく
  if (courseCache.size > 20) courseCache.clear();
  courseCache.set(key, c);
  return c;
}
const courseCache = new Map<string, Course>();

/**
 * 道のとなり合わない所どうしが、十分はなれているか（道がくっついたり重なったりしない）。
 * 道の長さで道幅の3倍より遠い2点は、道幅＋0.04 よりはなれていること
 */
export function separated(c: Course): boolean {
  const gap = Math.ceil((c.width * 3) / STEP);
  for (let i = 0; i < c.path.length; i += 2) {
    for (let j = i + gap; j < c.path.length; j += 2) {
      if (dist(c.path[i], c.path[j]) < c.width + 0.04) return false;
    }
  }
  return true;
}

/** 点を通るなめらかな線（Catmull-Rom） */
function smooth(pts: Point[], per: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push({ ...pts[pts.length - 1] });
  return out;
}

/** 線を、ほぼ等間隔（STEP）の点にならべ直す */
function resample(line: Point[]): Point[] {
  const out = [{ ...line[0] }];
  let left = STEP;
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1];
    const b = line[i];
    let d = dist(a, b);
    while (d >= left) {
      const t = left / d;
      a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      out.push(a);
      d -= left;
      left = STEP;
    }
    left -= d;
  }
  const last = line[line.length - 1];
  if (dist(out[out.length - 1], last) > STEP * 0.3) out.push({ ...last });
  return out;
}

function buildCourse(seed: number, level: Level, attempt: number): Course {
  const rand = rng((seed ^ 0x5bd1e995) + attempt * 7919);
  const spec = LEVEL_SPEC[level];
  const wobble = spec.wobble * Math.max(0, 1 - attempt / 30);
  // 下から上へ、横に行ったり来たりする（左右いっぱいを使う）
  const lanes = spec.lanes;
  const pts: Point[] = [];
  let side = rand() < 0.5 ? 0 : 1;
  for (let i = 0; i < lanes; i++) {
    const y = 1 - i / (lanes - 1); // 1（下）〜 0（上）。あとで広げる
    const jit = () => (rand() - 0.5) * 2 * wobble;
    const from = i === 0 ? { x: 0.5, y } : { x: 1 - side, y: y + jit() * 0.5 };
    const to = i === lanes - 1 ? { x: 0.3 + rand() * 0.4, y } : { x: side, y: y + jit() * 0.5 };
    pts.push(from);
    // とちゅうに1〜2か所のくねくね
    const bends = i === 0 || i === lanes - 1 ? 1 : 1 + Math.floor(rand() * 2);
    for (let k = 1; k <= bends; k++) {
      const t = k / (bends + 1);
      pts.push({ x: from.x + (to.x - from.x) * t, y: y + jit() * 1.6 });
    }
    pts.push(to);
    side = 1 - side;
  }
  let line = smooth(pts, 30);
  // コースいっぱいに広げる（道がはみ出さないように、まわりに余白をとる）
  const m = spec.width / 2 + 0.03;
  const xs = line.map((p) => p.x);
  const ys = line.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  line = line.map((p) => ({
    x: m + ((p.x - x0) / (x1 - x0)) * (1 - 2 * m),
    y: m + 0.04 + ((p.y - y0) / (y1 - y0)) * (HEIGHT - 2 * m - 0.04),
  }));
  const path = resample(line);
  return {
    path,
    width: spec.width,
    shortcuts: [],
    ballR: BALL_R,
    goalR: GOAL_R,
    start: { ...path[0] },
    goal: { ...path[path.length - 1] },
  };
}

/** 線分 a-b と点 p の距離 */
function segDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/**
 * 近道を作る。縦の線 x = X が本道と交わる所のうち、上下にとなり合う2か所で、
 * 本道を通ると大回り（折り返し）になる所を、まっすぐの細い橋でつなぐ。
 * 近くなる分が多いほど道幅をせまくする
 */
function makeShortcuts(c: Course, seed: number, level: Level): Shortcut[] {
  const rand = rng((seed ^ 0x2c1b3c6d) + 17);
  const want = LEVEL_SPEC[level].shortcuts;
  const out: Shortcut[] = [];
  for (let tries = 0; out.length < want && tries < 300; tries++) {
    const X = 0.22 + rand() * 0.56;
    const cross: { index: number; y: number }[] = [];
    for (let i = 0; i < c.path.length - 1; i++) {
      const a = c.path[i];
      const b = c.path[i + 1];
      if ((a.x - X) * (b.x - X) > 0 || a.x === b.x) continue;
      const t = (X - a.x) / (b.x - a.x);
      cross.push({ index: i + t, y: a.y + (b.y - a.y) * t });
    }
    cross.sort((p, q) => p.y - q.y);
    if (cross.length < 2) continue;
    const k = Math.floor(rand() * (cross.length - 1));
    const [p, q] = [cross[k], cross[k + 1]];
    const len = q.y - p.y;
    const saves = Math.abs(q.index - p.index) * STEP - len;
    // 空の上を渡る所が短すぎる橋は作らない
    if (saves < 0.3 || len < c.width + 0.06) continue;
    // ほかの近道とくっつかないように
    if (out.some((s) => Math.abs(s.from.x - X) < 0.16 && Math.min(s.to.y, q.y) > Math.max(s.from.y, p.y) - 0.15)) continue;
    const width = Math.max(MIN_SHORTCUT_WIDTH, c.width * (0.65 - 0.35 * Math.min(1, saves / 1.4)));
    // 橋の、空の上を渡る所は、本道から十分はなれていること（本道ぞいに走る橋は作らない）
    const reach = c.width / 2 + width / 2;
    let clear = nearest(c, { x: X, y: (p.y + q.y) / 2 }).dist >= reach + 0.005;
    for (let y = p.y + reach * 1.3 + 0.02; y < q.y - reach * 1.3 - 0.02 && clear; y += STEP) {
      if (nearest(c, { x: X, y }).dist < reach + 0.005) clear = false;
    }
    if (!clear) continue;
    const r3 = (v: number) => Math.round(v * 1e4) / 1e4;
    out.push({ from: { x: r3(X), y: r3(p.y) }, to: { x: r3(X), y: r3(q.y) }, width: r3(width), saves: r3(saves) });
  }
  return out;
}

/** 道のまん中の線でいちばん近い点（何番めか）と、そこまでの距離 */
export function nearest(c: Course, p: Point): { index: number; dist: number } {
  let best = { index: 0, dist: Infinity };
  for (let i = 0; i < c.path.length - 1; i++) {
    const a = c.path[i];
    const b = c.path[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const d = Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
    if (d < best.dist) best = { index: t < 0.5 ? i : i + 1, dist: d };
  }
  return best;
}

/** ボールの中心が道の上にあるか */
export const onRoad = (c: Course, p: Point) =>
  nearest(c, p).dist <= c.width / 2 || c.shortcuts.some((s) => segDist(p, s.from, s.to) <= s.width / 2);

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
 * ゴールの穴に入ったら goal、道からはみ出したら off を返す
 */
export function stepBall(c: Course, b: Ball, tilt: Point, dt: number): { ball: Ball; fell: "goal" | "off" | null } {
  let vx = b.vx + tilt.x * TILT_ACCEL * dt;
  let vy = b.vy + tilt.y * TILT_ACCEL * dt;
  const keep = Math.max(0, 1 - FRICTION * dt);
  vx *= keep;
  vy *= keep;
  const sp = Math.hypot(vx, vy);
  if (sp > MAX_SPEED) {
    vx *= MAX_SPEED / sp;
    vy *= MAX_SPEED / sp;
  }
  const ball = { x: b.x + vx * dt, y: b.y + vy * dt, vx, vy };
  // ボールの中心がゴールの穴の上に来たら入る。速すぎると通りすぎる
  if (dist(ball, c.goal) < c.goalR - c.ballR * 0.3 && Math.hypot(vx, vy) < CAPTURE_SPEED) return { ball, fell: "goal" };
  // ボールの中心が道からはみ出したら落ちる
  if (!onRoad(c, ball)) return { ball, fell: "off" };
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
