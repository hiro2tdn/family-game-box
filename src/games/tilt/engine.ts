import type { ApplyResult, GameResult } from "../../platform/types";
import type { Course, Level, Point, TiltAction, TiltOptions, TiltState, Wall } from "./types";

// ---------------------------------------------------------------------------
// 大きさと動き（コースの横の幅を 1 とする）
// ---------------------------------------------------------------------------

/** コースの縦の長さ（横は 1）。迷路のマスは横:縦 = 2:3 にならべるので正方形になる */
export const HEIGHT = 1.5;
/** かべの厚さ */
export const WALL = 0.018;
/** いっぱいに傾けたときの加速 */
export const TILT_ACCEL = 1.6;
/** ころがる抵抗（1秒あたりに減る速さの割合） */
export const FRICTION = 0.6;
export const MAX_SPEED = 1.3;
/** かべではね返るときに残る速さ */
export const BOUNCE = 0.35;
/** これより速いと、ゴールの穴の上を通りすぎる */
export const CAPTURE_SPEED = 1;
/** 何度傾けたら「いっぱい」か */
export const FULL_TILT_DEG = 25;

export const LEVELS: { value: Level; label: string }[] = [
  { value: "easy", label: "やさしい" },
  { value: "normal", label: "ふつう" },
  { value: "hard", label: "むずかしい" },
];
/** 横のマスの数（縦はその1.5倍）、迷路に足す抜け道の数、落とし穴の数 */
export const LEVEL_SPEC: Record<Level, { cols: number; loops: number; traps: number }> = {
  easy: { cols: 4, loops: 1, traps: 1 },
  normal: { cols: 6, loops: 3, traps: 4 },
  hard: { cols: 8, loops: 5, traps: 8 },
};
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
// 迷路を作る
// ---------------------------------------------------------------------------

const RIGHT = 1;
const DOWN = 2;

/** となりのマスへ通れるか */
function passable(c: { cols: number; rows: number; open: number[] }, i: number, j: number, di: number, dj: number): boolean {
  const a = i + di;
  const b = j + dj;
  if (a < 0 || b < 0 || a >= c.cols || b >= c.rows) return false;
  if (di === 1) return (c.open[j * c.cols + i] & RIGHT) !== 0;
  if (di === -1) return (c.open[j * c.cols + a] & RIGHT) !== 0;
  if (dj === 1) return (c.open[j * c.cols + i] & DOWN) !== 0;
  return (c.open[b * c.cols + i] & DOWN) !== 0;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** マス k から、通れるマスをたどったときの距離と、ひとつ前のマス（blocked のマスは通らない） */
function walk(c: { cols: number; rows: number; open: number[] }, from: number, blocked: Set<number> = new Set()) {
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length) {
    const k = queue.shift()!;
    const i = k % c.cols;
    const j = Math.floor(k / c.cols);
    for (const [di, dj] of DIRS) {
      const nk = (j + dj) * c.cols + i + di;
      if (!passable(c, i, j, di, dj) || prev.has(nk) || blocked.has(nk)) continue;
      prev.set(nk, k);
      queue.push(nk);
    }
  }
  return prev;
}

const cellOf = (c: Course, p: Point) =>
  Math.min(c.rows - 1, Math.floor((p.y / HEIGHT) * c.rows)) * c.cols + Math.min(c.cols - 1, Math.floor(p.x * c.cols));

/** スタートからゴールまで、落とし穴のマスを通らずに行けるか */
export function reachable(c: Course): boolean {
  const blocked = new Set(c.traps.map((t) => cellOf(c, t)));
  return walk(c, cellOf(c, c.start), blocked).has(cellOf(c, c.goal));
}

/** コースを作る（シードとむずかしさから決まる） */
export function makeCourse(seed: number, level: Level): Course {
  const key = `${seed}:${level}`;
  const hit = courseCache.get(key);
  if (hit) return hit;
  const c = buildCourse(seed, level);
  // 対局は履歴から何度も作り直すので、同じコースは覚えておく
  if (courseCache.size > 20) courseCache.clear();
  courseCache.set(key, c);
  return c;
}
const courseCache = new Map<string, Course>();

function buildCourse(seed: number, level: Level): Course {
  const rand = rng(seed ^ 0x5bd1e995);
  const spec = LEVEL_SPEC[level];
  const cols = spec.cols;
  const rows = Math.round(cols * HEIGHT);
  const cell = 1 / cols;
  const open = Array<number>(cols * rows).fill(0);
  const m = { cols, rows, open };
  const center = (k: number): Point => ({ x: ((k % cols) + 0.5) * cell, y: (Math.floor(k / cols) + 0.5) * cell });
  const carve = (i: number, j: number, di: number, dj: number) => {
    if (di === 1) open[j * cols + i] |= RIGHT;
    else if (di === -1) open[j * cols + i - 1] |= RIGHT;
    else if (dj === 1) open[j * cols + i] |= DOWN;
    else open[(j - 1) * cols + i] |= DOWN;
  };

  // 穴掘り法：まだ行っていないとなりへ進み、行き止まりなら戻る
  const startK = (rows - 1) * cols + Math.floor(cols / 2);
  const seen = new Set([startK]);
  const stack = [startK];
  while (stack.length) {
    const k = stack[stack.length - 1];
    const i = k % cols;
    const j = Math.floor(k / cols);
    const next = DIRS.filter(([di, dj]) => {
      const a = i + di;
      const b = j + dj;
      return a >= 0 && b >= 0 && a < cols && b < rows && !seen.has(b * cols + a);
    });
    if (!next.length) {
      stack.pop();
      continue;
    }
    const [di, dj] = next[Math.floor(rand() * next.length)];
    carve(i, j, di, dj);
    const nk = (j + dj) * cols + i + di;
    seen.add(nk);
    stack.push(nk);
  }
  // 抜け道を少し足す（道がひとつだけにならないように）
  for (let n = 0, tries = 0; n < spec.loops && tries < 200; tries++) {
    const i = Math.floor(rand() * cols);
    const j = Math.floor(rand() * rows);
    const right = rand() < 0.5;
    if (right ? i >= cols - 1 || open[j * cols + i] & RIGHT : j >= rows - 1 || open[j * cols + i] & DOWN) continue;
    open[j * cols + i] |= right ? RIGHT : DOWN;
    n++;
  }

  // ゴールはいちばん上の段。スタートからいちばん遠いマスにする
  const fromStart = walk(m, startK);
  const depth = (k: number) => {
    let d = 0;
    for (let p = fromStart.get(k)!; p !== -1; p = fromStart.get(p)!) d++;
    return d;
  };
  let goalK = 0;
  for (let i = 0; i < cols; i++) if (depth(i) > depth(goalK)) goalK = i;

  // いちばん近い道（落とし穴は置かない）
  const path = new Set<number>();
  for (let k = goalK; k !== -1; k = fromStart.get(k)!) path.add(k);

  // 落とし穴：道からそれたマスに置く。道のとなりのマス（まちがえて曲がると落ちる所）を先に選ぶ
  const offPath = [...Array(cols * rows).keys()].filter((k) => !path.has(k));
  const nearPath = (k: number) => {
    const i = k % cols;
    const j = Math.floor(k / cols);
    return DIRS.some(([di, dj]) => passable(m, i, j, di, dj) && path.has((j + dj) * cols + i + di));
  };
  const order = offPath.map((k) => ({ k, w: (nearPath(k) ? 0 : 1) + rand() })).sort((a, b) => a.w - b.w);
  const trapKs: number[] = [];
  for (const { k } of order) {
    if (trapKs.length >= spec.traps) break;
    const adjacent = trapKs.some((t) => Math.abs((t % cols) - (k % cols)) + Math.abs(Math.floor(t / cols) - Math.floor(k / cols)) <= 1);
    if (!adjacent) trapKs.push(k);
  }

  return {
    cols,
    rows,
    open,
    walls: buildWalls(cols, rows, open),
    ballR: cell * 0.24,
    goalR: cell * 0.32,
    trapR: cell * 0.3,
    start: center(startK),
    goal: center(goalK),
    traps: trapKs.map(center),
  };
}

/** 通れない所にかべを立てる（まっすぐ続くかべは1本にまとめる） */
function buildWalls(cols: number, rows: number, open: number[]): Wall[] {
  const cell = 1 / cols;
  const t = WALL / 2;
  const walls: Wall[] = [];
  // 横のかべ（j 段めのマスの上の線）
  for (let j = 0; j <= rows; j++) {
    let from = -1;
    for (let i = 0; i <= cols; i++) {
      const has = i < cols && (j === 0 || j === rows || !(open[(j - 1) * cols + i] & DOWN));
      if (has && from < 0) from = i;
      if (!has && from >= 0) {
        walls.push({ x: from * cell - t, y: j * cell - t, w: (i - from) * cell + WALL, h: WALL });
        from = -1;
      }
    }
  }
  // 縦のかべ（i 列めのマスの左の線）
  for (let i = 0; i <= cols; i++) {
    let from = -1;
    for (let j = 0; j <= rows; j++) {
      const has = j < rows && (i === 0 || i === cols || !(open[j * cols + i - 1] & RIGHT));
      if (has && from < 0) from = j;
      if (!has && from >= 0) {
        walls.push({ x: i * cell - t, y: from * cell - t, w: WALL, h: (j - from) * cell + WALL });
        from = -1;
      }
    }
  }
  return walls;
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
  const r = c.ballR;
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
  let x = b.x + vx * dt;
  let y = b.y + vy * dt;
  // かべに当たったら押しもどして、はね返る
  for (const w of c.walls) {
    const nx = Math.max(w.x, Math.min(w.x + w.w, x));
    const ny = Math.max(w.y, Math.min(w.y + w.h, y));
    let dx = x - nx;
    let dy = y - ny;
    let d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d < 1e-9) {
      // 中心がかべの中：いちばん近い辺から外へ
      const out = [
        { d: x - w.x, dx: -1, dy: 0 },
        { d: w.x + w.w - x, dx: 1, dy: 0 },
        { d: y - w.y, dx: 0, dy: -1 },
        { d: w.y + w.h - y, dx: 0, dy: 1 },
      ].sort((a, b2) => a.d - b2.d)[0];
      dx = out.dx;
      dy = out.dy;
      x += out.dx * (out.d + r);
      y += out.dy * (out.d + r);
    } else {
      dx /= d;
      dy /= d;
      x += dx * (r - d);
      y += dy * (r - d);
    }
    const vn = vx * dx + vy * dy;
    if (vn < 0) {
      vx -= (1 + BOUNCE) * vn * dx;
      vy -= (1 + BOUNCE) * vn * dy;
    }
  }
  x = Math.max(r, Math.min(1 - r, x));
  y = Math.max(r, Math.min(HEIGHT - r, y));
  const ball = { x, y, vx, vy };
  // ボールの中心が穴の上に来たら落ちる。ゴールは速すぎると通りすぎる
  if (dist(ball, c.goal) < c.goalR - r * 0.3 && Math.hypot(vx, vy) < CAPTURE_SPEED) return { ball, fell: "goal" };
  if (c.traps.some((t) => dist(ball, t) < c.trapR - r * 0.2)) return { ball, fell: "trap" };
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
