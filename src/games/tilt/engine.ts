import type { ApplyResult, GameResult } from "../../platform/types";
import type { Boost, Course, Level, Point, Shortcut, TiltAction, TiltOptions, TiltState, TiltStats, Warp } from "./types";

// ---------------------------------------------------------------------------
// 大きさと動き（コースの横の幅を 1 とする）
// ---------------------------------------------------------------------------

/** コースの縦の長さ（横は 1） */
export const HEIGHT = 1.5;
export const BALL_R = 0.028;
export const GOAL_R = 0.045;
/**
 * 地面ごとの動き。accel：いっぱいに傾けたときの加速、friction：ころがる抵抗（1秒あたりに減る速さの割合）、
 * cap：傾けて出せるいちばんの速さ、decay：cap より速いとき（ダッシュ板のあとなど）に1秒あたりに減る割合
 */
export const SURFACES = {
  /** 道 */
  road: { accel: 1.5, friction: 0.8, cap: 0.9, decay: 1.5 },
  /** 草むら（道の外）。とてもおそい */
  grass: { accel: 1.2, friction: 5, cap: 0.12, decay: 8 },
  /** 氷。すべって止まりにくく、曲がりにくい */
  ice: { accel: 0.5, friction: 0.05, cap: 1, decay: 0.3 },
} as const;
/** ダッシュ板の大きさ（半径）と、乗ったときの速さ */
export const BOOST_R = 0.035;
export const BOOST_SPEED = 1.5;
/** じゃまなくいの半径と、はね返る強さ */
export const BUMPER_R = 0.022;
export const BUMPER_BOUNCE = 1;
/** ワープの入口の大きさ（半径） */
export const WARP_R = 0.035;
/** コースのわく・森ではね返るときに残る速さ */
export const EDGE_BOUNCE = 0.4;
/** 道のふちから外の草むらの幅。その外は森で、入れない（はね返る） */
export const GRASS_BAND = 0.045;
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
/** 本道の道幅、横に行ったり来たりする回数、くねくねの強さ、近道の数、ギミックの数 */
export const LEVEL_SPEC: Record<
  Level,
  { width: number; lanes: number; wobble: number; shortcuts: number; boosts: number; ice: number; bumpers: number; warps: number }
> = {
  easy: { width: 0.2, lanes: 4, wobble: 0.04, shortcuts: 3, boosts: 2, ice: 0, bumpers: 2, warps: 1 },
  normal: { width: 0.14, lanes: 5, wobble: 0.06, shortcuts: 4, boosts: 3, ice: 1, bumpers: 4, warps: 1 },
  hard: { width: 0.095, lanes: 6, wobble: 0.07, shortcuts: 5, boosts: 3, ice: 2, bumpers: 6, warps: 1 },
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
  c = { ...c, ...makeGimmicks(c, seed, level) };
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
      if (dist(c.path[i], c.path[j]) < c.width + GRASS_BAND * 2 + 0.02) return false;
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
    boosts: [],
    ice: [],
    bumpers: [],
    warps: [],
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

/**
 * ギミックを本道に置く。スタートとゴールのそば、近道の両はしのそばには置かない。
 * ギミックどうしは道の長さで 0.18 以上（くいは 0.08 以上）はなす
 */
function makeGimmicks(c: Course, seed: number, level: Level): Pick<Course, "boosts" | "ice" | "bumpers" | "warps"> {
  const rand = rng((seed ^ 0x6a09e667) + 31);
  const spec = LEVEL_SPEC[level];
  const n = c.path.length;
  const used: [number, number][] = [];
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  /** 本道の from〜to 番めが空いていれば使う */
  const take = (from: number, to: number, gap = 18): boolean => {
    if (from < 35 || to > n - 35) return false;
    if (used.some(([a, b]) => from < b + gap && to > a - gap)) return false;
    for (let i = from; i <= to; i++) {
      if (c.shortcuts.some((s) => dist(c.path[i], s.from) < c.width * 0.8 || dist(c.path[i], s.to) < c.width * 0.8)) return false;
    }
    used.push([from, to]);
    return true;
  };
  const tangent = (i: number) => {
    const a = c.path[Math.max(0, i - 2)];
    const b = c.path[Math.min(n - 1, i + 2)];
    const l = dist(a, b) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const pick = (len: number, fromRatio = 0, toRatio = 1, gap = 18): number => {
    for (let t = 0; t < 200; t++) {
      const i = Math.floor(n * (fromRatio + rand() * (toRatio - fromRatio)));
      if (take(i, i + len, gap)) return i;
    }
    return -1;
  };

  const ice: { from: number; to: number }[] = [];
  for (let k = 0; k < spec.ice; k++) {
    const len = 30 + Math.floor(rand() * 15);
    const i = pick(len);
    if (i >= 0) ice.push({ from: i, to: i + len });
  }
  const warps: Warp[] = [];
  for (let tries = 0; warps.length < spec.warps && tries < 200; tries++) {
    // 入口は道のはしの方、出口は道の長さで 2〜3割ほど先
    const i = pick(0, 0.1, 0.6);
    if (i < 0) break;
    const jump = Math.floor(n * (0.18 + rand() * 0.14));
    if (!take(i + jump, i + jump)) {
      used.pop();
      continue;
    }
    const tg = tangent(i);
    const side = rand() < 0.5 ? 1 : -1;
    const off = c.width * 0.25 * side;
    const from = { x: r4(c.path[i].x - tg.y * off), y: r4(c.path[i].y + tg.x * off) };
    const q = c.path[i + jump];
    warps.push({ from, to: { x: r4(q.x), y: r4(q.y) } });
  }
  const boosts: Boost[] = [];
  for (let k = 0; k < spec.boosts; k++) {
    const i = pick(0);
    if (i < 0) continue;
    const tg = tangent(i);
    boosts.push({ x: r4(c.path[i].x), y: r4(c.path[i].y), dx: r4(tg.x), dy: r4(tg.y) });
  }
  const bumpers: Point[] = [];
  for (let k = 0; k < spec.bumpers; k++) {
    const i = pick(0, 0, 1, 8);
    if (i < 0) continue;
    const tg = tangent(i);
    const off = c.width * 0.22 * (rand() < 0.5 ? 1 : -1);
    bumpers.push({ x: r4(c.path[i].x - tg.y * off), y: r4(c.path[i].y + tg.x * off) });
  }
  return { boosts, ice, bumpers, warps };
}

/** 道のまん中の線でいちばん近い点（何番めか）と、そこまでの距離 */
export function nearest(c: Course, p: Point): { index: number; dist: number; at: Point } {
  let best = { index: 0, dist: Infinity, at: c.path[0] };
  for (let i = 0; i < c.path.length - 1; i++) {
    const a = c.path[i];
    const b = c.path[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const d = Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
    if (d < best.dist) best = { index: t < 0.5 ? i : i + 1, dist: d, at: { x: a.x + dx * t, y: a.y + dy * t } };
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
 * いちばん近い道（本道か近道）と、道のふちからの距離（道の上ならマイナス）。
 * out は道から外へ向かう向き（長さ1）
 */
export function roadNear(
  c: Course,
  p: Point,
): { edge: number; index: number; onMain: boolean; shortcut: number; at: Point; out: Point; half: number } {
  const m = nearest(c, p);
  let best = { edge: m.dist - c.width / 2, index: m.index, onMain: true, shortcut: -1, at: m.at, half: c.width / 2 };
  c.shortcuts.forEach((s, k) => {
    const dx = s.to.x - s.from.x;
    const dy = s.to.y - s.from.y;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - s.from.x) * dx + (p.y - s.from.y) * dy) / l2));
    const at = { x: s.from.x + dx * t, y: s.from.y + dy * t };
    const edge = Math.hypot(p.x - at.x, p.y - at.y) - s.width / 2;
    if (edge < best.edge) best = { edge, index: m.index, onMain: false, shortcut: k, at, half: s.width / 2 };
  });
  const d = Math.hypot(p.x - best.at.x, p.y - best.at.y);
  const out = d > 1e-9 ? { x: (p.x - best.at.x) / d, y: (p.y - best.at.y) / d } : { x: 0, y: 0 };
  return { ...best, out };
}

/** その場所の地面（森の中は草むらとして扱う） */
export function surfaceAt(c: Course, p: Point): keyof typeof SURFACES {
  const r = roadNear(c, p);
  if (r.edge > 0) return "grass";
  if (r.onMain && c.ice.some((z) => r.index >= z.from && r.index <= z.to)) return "ice";
  return "road";
}

export type BallEvent = "boost" | "bump" | "warp" | null;

/**
 * ボールを dt 秒すすめる。tilt は傾き（-1〜1。x は右が下がると正、y は手前が下がると正）。
 * ゴールの穴に入ったら goal。ダッシュ板・くい・ワープに当たったら event
 */
export function stepBall(c: Course, b: Ball, tilt: Point, dt: number): { ball: Ball; goal: boolean; event: BallEvent } {
  const f = SURFACES[surfaceAt(c, b)];
  let event: BallEvent = null;
  let vx = b.vx + tilt.x * f.accel * dt;
  let vy = b.vy + tilt.y * f.accel * dt;
  const keep = Math.max(0, 1 - f.friction * dt);
  vx *= keep;
  vy *= keep;
  // 傾けて出せるのは cap まで。それより速かったとき（ダッシュ板のあとなど）は、少しずつ cap までおそくなる
  const sp = Math.hypot(vx, vy);
  const allowed = Math.max(f.cap, Math.hypot(b.vx, b.vy) * (1 - f.decay * dt));
  if (sp > allowed) {
    vx *= allowed / sp;
    vy *= allowed / sp;
  }
  // ダッシュ板：矢印の向きにいきおいをつける
  for (const o of c.boosts) {
    if (dist(b, o) > BOOST_R) continue;
    const along = vx * o.dx + vy * o.dy;
    if (along < BOOST_SPEED) {
      if (along < BOOST_SPEED * 0.8) event = "boost";
      vx += o.dx * (BOOST_SPEED - along);
      vy += o.dy * (BOOST_SPEED - along);
    }
  }
  let x = b.x + vx * dt;
  let y = b.y + vy * dt;
  // じゃまなくい：当たるとはね返る
  for (const o of c.bumpers) {
    const dx = x - o.x;
    const dy = y - o.y;
    const d = Math.hypot(dx, dy);
    const r = c.ballR + BUMPER_R;
    if (d >= r || d < 1e-9) continue;
    const nx = dx / d;
    const ny = dy / d;
    x = o.x + nx * r;
    y = o.y + ny * r;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      vx -= (1 + BUMPER_BOUNCE) * vn * nx;
      vy -= (1 + BUMPER_BOUNCE) * vn * ny;
      event = "bump";
    }
  }
  // 森：草むらの外には入れない（道の方へはね返る）
  const near = roadNear(c, { x, y });
  if (near.edge > GRASS_BAND && (near.out.x || near.out.y)) {
    const keep = near.half + GRASS_BAND;
    x = near.at.x + near.out.x * keep;
    y = near.at.y + near.out.y * keep;
    const vn = vx * near.out.x + vy * near.out.y;
    if (vn > 0) {
      vx -= (1 + EDGE_BOUNCE) * vn * near.out.x;
      vy -= (1 + EDGE_BOUNCE) * vn * near.out.y;
    }
  }
  // コースのわく
  const r = c.ballR;
  if (x < r) [x, vx] = [r, Math.abs(vx) * EDGE_BOUNCE];
  if (x > 1 - r) [x, vx] = [1 - r, -Math.abs(vx) * EDGE_BOUNCE];
  if (y < r) [y, vy] = [r, Math.abs(vy) * EDGE_BOUNCE];
  if (y > HEIGHT - r) [y, vy] = [HEIGHT - r, -Math.abs(vy) * EDGE_BOUNCE];
  // ワープ：入口に入ると出口へ（速さは少し残す）
  for (const w of c.warps) {
    if (dist({ x, y }, w.from) < WARP_R) {
      x = w.to.x;
      y = w.to.y;
      vx *= 0.3;
      vy *= 0.3;
      event = "warp";
      break;
    }
  }
  const ball = { x, y, vx, vy };
  // ボールの中心がゴールの穴の上に来たら入る。速すぎると通りすぎる
  const goal = dist(ball, c.goal) < c.goalR - c.ballR * 0.3 && Math.hypot(vx, vy) < CAPTURE_SPEED;
  return { ball, goal, event };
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
    stats: Array(n).fill(null),
  };
}

/** 送られてきた記録を、おかしな値をはじいて整える（だめなら null） */
export function cleanStats(v: unknown): TiltStats | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const keys = ["grass", "shortcuts", "bumps", "boosts", "warps", "progress"] as const;
  if (!keys.every((k) => finite(o[k]) && (o[k] as number) >= 0)) return null;
  const n = (k: (typeof keys)[number], max: number) => Math.min(max, Math.round(o[k] as number));
  return { grass: n("grass", 3_600_000), shortcuts: n("shortcuts", 99), bumps: n("bumps", 9999), boosts: n("boosts", 9999), warps: n("warps", 9999), progress: n("progress", 100) };
}
const withStats = (state: TiltState, player: number, st: unknown) => {
  const c = cleanStats(st);
  return c ? state.stats.map((q, i) => (i === player ? c : q)) : state.stats;
};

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
      return { ok: true, state: { ...state, pos: state.pos.map((q, i) => (i === player ? p : q)), stats: withStats(state, player, action.st) } };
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
          stats: withStats(state, player, action.st),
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
  return { winner: seat, winners: [seat], reason, details: statLines(s) };
}

/** 結果に出す、みんなの記録（ゲームの難しさを調べるため） */
export function statLines(s: TiltState): string[] {
  const order = s.names.map((_, i) => i).sort((a, b) => {
    if (s.winner?.seat === a) return -1;
    if (s.winner?.seat === b) return 1;
    return (s.stats[b]?.progress ?? 0) - (s.stats[a]?.progress ?? 0);
  });
  return order.map((i) => {
    const st = s.stats[i];
    const who = s.names.length > 1 ? `${s.names[i]}：` : "";
    const head = s.winner?.seat === i ? `${seconds(s.winner.ms)}秒でゴール` : `コースの${st?.progress ?? 0}%まで`;
    if (!st) return `${who}${head}`;
    return `${who}${head}／草むら${seconds(st.grass)}秒／近道${st.shortcuts}本／くい${st.bumps}回／ダッシュ${st.boosts}回／ワープ${st.warps}回`;
  });
}
