import type { ApplyResult, GameResult } from "../../platform/types";
import type { Boost, Course, CourseId, ItemKind, Point, TiltAction, TiltOptions, TiltState, TiltStats } from "./types";

// ---------------------------------------------------------------------------
// 大きさと動き（コースの横の幅を 1 とする）
// ---------------------------------------------------------------------------

/** コースの縦の長さ（横は 1） */
export const HEIGHT = 1.5;
/** 何周したら勝ちか */
export const LAPS = 3;
export const BALL_R = 0.028;
/**
 * 地面ごとの動き。accel：いっぱいに傾けたときの加速、friction：ころがる抵抗（1秒あたりに減る速さの割合）、
 * cap：傾けて出せるいちばんの速さ、decay：cap より速いとき（ダッシュのあとなど）に1秒あたりに減る割合
 */
export const SURFACES = {
  /** 道 */
  road: { accel: 1.5, friction: 0.8, cap: 0.9, decay: 1.5 },
  /** 草むら（道のまわり）。とてもおそい */
  grass: { accel: 1.2, friction: 5, cap: 0.12, decay: 8 },
  /** 氷。つるつるで、ほとんど止まらず曲がれない（入ったときの向きのまますべっていく） */
  ice: { accel: 0.15, friction: 0, cap: 1.4, decay: 0.05 },
} as const;
/** うんち・かみなりでおそくなっているときは、出せる速さがこの割合になる */
export const SLOW_FACTOR = 0.35;
/** ダッシュ板の大きさ（半径）と、乗ったとき・アイテムのダッシュを使ったときの速さ */
export const BOOST_R = 0.035;
export const BOOST_SPEED = 1.5;
/** じゃまなくいの半径と、はね返る強さ */
export const BUMPER_R = 0.022;
export const BUMPER_BOUNCE = 1;
/** アイテムの箱の大きさ（半径）。取ってからまた出てくるまで（ミリ秒） */
export const ITEM_R = 0.03;
export const ITEM_RESPAWN_MS = 3000;
/** うんちの大きさ（半径）、当たったらおそくなる時間、かみなりでおそくなる時間（ミリ秒） */
export const MUD_R = 0.035;
export const MUD_SLOW_MS = 1500;
export const THUNDER_SLOW_MS = 4000;
/** コースに落ちていられるうんちの数（多いときは古いものから消える） */
export const MAX_MUDS = 8;
/** 森ではね返るときに残る速さ */
export const EDGE_BOUNCE = 0.4;
/** 道のふちから外の草むらの幅。その外は森で、入れない（はね返る） */
export const GRASS_BAND = 0.045;
/** 何度傾けたら「いっぱい」か */
export const FULL_TILT_DEG = 25;
/** 道のまん中の線の点の間隔 */
const STEP = 0.01;

/**
 * 決まったコース。道の形（まん中の線が通る点。ぐるっと一周する順に）と、そのコースだけのギミック。
 * 場所は「スタート・ゴールの線から道のりで何割の所か」（0〜1）で書く。
 * bumpers の side は道のまん中からのずれ（道幅の何割か。マイナスは左）
 */
export interface CourseSpec {
  id: CourseId;
  /** コースの名前 */
  label: string;
  /** どんなコースか（ひとこと） */
  note: string;
  width: number;
  points: Point[];
  items: number[];
  boosts?: number[];
  ice?: [number, number][];
  bumpers?: [number, number][];
}

export const COURSES: CourseSpec[] = [
  {
    id: "meadow",
    label: "はらっぱ",
    note: "広い道に、ダッシュ板がたくさん",
    width: 0.19,
    points: [
      { x: 0.5, y: 1.5 },
      { x: 0.9, y: 1.38 },
      { x: 1, y: 1.05 },
      { x: 0.82, y: 0.75 },
      { x: 0.97, y: 0.42 },
      { x: 0.8, y: 0.07 },
      { x: 0.35, y: 0.02 },
      { x: 0.04, y: 0.3 },
      { x: 0.2, y: 0.72 },
      { x: 0.02, y: 1.08 },
      { x: 0.13, y: 1.4 },
    ],
    items: [0.3, 0.72],
    boosts: [0.1, 0.22, 0.42, 0.55, 0.64, 0.86],
  },
  {
    id: "lake",
    label: "こおりの湖",
    note: "つるつるの氷で、曲がれずにすべる",
    width: 0.17,
    points: [
      { x: 0.5, y: 1.5 },
      { x: 0.92, y: 1.44 },
      { x: 1, y: 1.12 },
      { x: 0.98, y: 0.4 },
      { x: 0.92, y: 0.04 },
      { x: 0.7, y: 0 },
      { x: 0.5, y: 0.2 },
      { x: 0.3, y: 0 },
      { x: 0.08, y: 0.04 },
      { x: 0.02, y: 0.4 },
      { x: 0, y: 1.12 },
      { x: 0.08, y: 1.44 },
    ],
    items: [0.25, 0.75],
    ice: [
      [0.08, 0.2],
      [0.36, 0.47],
      [0.53, 0.64],
      [0.8, 0.92],
    ],
  },
  {
    id: "forest",
    label: "くいの森",
    note: "せまい道に、じゃまなくいがいっぱい",
    width: 0.13,
    points: [
      { x: 0.5, y: 1.5 },
      { x: 0.95, y: 1.42 },
      { x: 0.96, y: 1.1 },
      { x: 0.68, y: 1.1 },
      { x: 0.64, y: 0.96 },
      { x: 0.68, y: 0.82 },
      { x: 0.96, y: 0.7 },
      { x: 0.97, y: 0.2 },
      { x: 0.75, y: 0.02 },
      { x: 0.45, y: 0.1 },
      { x: 0.05, y: 0.02 },
      { x: 0.02, y: 0.45 },
      { x: 0.3, y: 0.46 },
      { x: 0.34, y: 0.6 },
      { x: 0.3, y: 0.74 },
      { x: 0.03, y: 0.86 },
      { x: 0.06, y: 1.42 },
    ],
    items: [0.3, 0.7],
    bumpers: [
      [0.08, 0.25],
      [0.14, -0.3],
      [0.2, 0.3],
      [0.37, -0.25],
      [0.44, 0.3],
      [0.5, -0.3],
      [0.58, 0.25],
      [0.64, -0.3],
      [0.78, 0.3],
      [0.84, -0.25],
      [0.9, 0.3],
    ],
  },
];
export const clampCourse = (id: unknown): CourseId => (COURSES.some((c) => c.id === id) ? (id as CourseId) : "meadow");
export const courseSpec = (id: CourseId): CourseSpec => COURSES.find((c) => c.id === id) ?? COURSES[0];

/** 人の呼び名の既定値（部屋で入れた名前がないときに使う。部屋の既定の名前と同じ並び） */
export const HUMAN_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

// ---------------------------------------------------------------------------
// コースを作る
// ---------------------------------------------------------------------------

/** コースを作る（決まったコース。どの端末でも同じ） */
export function makeCourse(id: CourseId): Course {
  const hit = courseCache.get(id);
  if (hit) return hit;
  const spec = courseSpec(id);
  const c = buildTrack(spec);
  const made = { ...c, ...placeGimmicks(c, spec) };
  courseCache.set(id, made);
  return made;
}
const courseCache = new Map<CourseId, Course>();

/** 道の上で、2点のあいだの道のりの点の数（ひとまわりなので、近い方の向きで数える） */
function along(c: Course, i: number, j: number): number {
  const n = c.path.length - 1;
  const d = Math.abs(i - j) % n;
  return Math.min(d, n - d);
}

/**
 * 道のとなり合わない所どうしが、十分はなれているか（道がくっついたり、草むらの帯どうしがつながって突っ切れたりしない）。
 * 道のりで道幅の3倍より遠い2点は、道幅＋草むらの帯2本分＋0.02 よりはなれていること
 */
export function separated(c: Course): boolean {
  const gap = Math.ceil((c.width * 3) / STEP);
  const need = c.width + GRASS_BAND * 2 + 0.02;
  for (let i = 0; i < c.path.length - 1; i += 2) {
    for (let j = i + gap; j < c.path.length - 1; j += 2) {
      if (along(c, i, j) >= gap && dist(c.path[i], c.path[j]) < need) return false;
    }
  }
  return true;
}

/** ひとまわりの点を通るなめらかな線（Catmull-Rom。最後の点は最初の点と同じ） */
function smoothLoop(pts: Point[], per: number): Point[] {
  const n = pts.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push({ ...out[0] });
  return out;
}

/** 線を、ほぼ等間隔（STEP）の点にならべ直す（最後の点は最初の点にそろえる） */
function resampleLoop(line: Point[]): Point[] {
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
  if (dist(out[out.length - 1], out[0]) < STEP * 0.5) out.pop();
  out.push({ ...out[0] });
  return out;
}

/**
 * ひとまわりの道を作る。決まった点をなめらかにつなぎ、コースいっぱいに広げ、
 * いちばん下の点をスタート・ゴールにする（右へ進む向き）
 */
function buildTrack(spec: CourseSpec): Course {
  let line = smoothLoop(spec.points, 40);
  // コースいっぱいに広げる（道と草むらがはみ出さないように、まわりに余白をとる）
  const m = spec.width / 2 + GRASS_BAND + 0.01;
  const xs = line.map((p) => p.x);
  const ys = line.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  line = line.map((p) => ({ x: m + ((p.x - x0) / (x1 - x0)) * (1 - 2 * m), y: m + ((p.y - y0) / (y1 - y0)) * (HEIGHT - 2 * m) }));
  // いちばん下の点からはじめ、右へ進む向き（画面で左回り）にする
  line.pop();
  let k = 0;
  line.forEach((p, i) => {
    if (p.y > line[k].y) k = i;
  });
  line = [...line.slice(k), ...line.slice(0, k)];
  if (line[1].x < line[0].x) line = [line[0], ...line.slice(1).reverse()];
  line.push({ ...line[0] });
  const path = resampleLoop(line).map((p) => ({ x: r4(p.x), y: r4(p.y) }));
  const back = path[path.length - 1 - Math.round(0.06 / STEP)];
  return { path, width: spec.width, boosts: [], ice: [], bumpers: [], itemBoxes: [], ballR: BALL_R, start: { ...back } };
}

/** コースのギミックとアイテムの箱を、決まった場所に置く */
function placeGimmicks(c: Course, spec: CourseSpec): Pick<Course, "boosts" | "ice" | "bumpers" | "itemBoxes"> {
  const n = c.path.length - 1;
  const at = (f: number) => Math.round(f * n) % n;
  const tangent = (i: number) => {
    const a = c.path[(i - 2 + n) % n];
    const b = c.path[(i + 2) % n];
    const l = dist(a, b) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const side = (i: number, off: number): Point => {
    const t = tangent(i);
    return { x: r4(c.path[i].x - t.y * off), y: r4(c.path[i].y + t.x * off) };
  };
  // アイテムの箱は、道幅いっぱいに2つならべる
  const itemBoxes = spec.items.flatMap((f) => [side(at(f), c.width * 0.22), side(at(f), -c.width * 0.22)]);
  const ice = (spec.ice ?? []).map(([a, b]) => ({ from: at(a), to: at(b) }));
  const boosts: Boost[] = (spec.boosts ?? []).map((f) => {
    const i = at(f);
    const t = tangent(i);
    return { x: c.path[i].x, y: c.path[i].y, dx: r4(t.x), dy: r4(t.y) };
  });
  const bumpers = (spec.bumpers ?? []).map(([f, s]) => side(at(f), c.width * s));
  return { boosts, ice, bumpers, itemBoxes };
}

// ---------------------------------------------------------------------------
// 道と地面
// ---------------------------------------------------------------------------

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
    if (d < best.dist) best = { index: t < 0.5 ? i : (i + 1) % (c.path.length - 1), dist: d, at: { x: a.x + dx * t, y: a.y + dy * t } };
  }
  return best;
}

/** 道のふちからの距離（道の上ならマイナス）と、道から外へ向かう向き（長さ1） */
export function roadNear(c: Course, p: Point): { edge: number; index: number; at: Point; out: Point } {
  const m = nearest(c, p);
  const out = m.dist > 1e-9 ? { x: (p.x - m.at.x) / m.dist, y: (p.y - m.at.y) / m.dist } : { x: 0, y: 0 };
  return { edge: m.dist - c.width / 2, index: m.index, at: m.at, out };
}

/** ボールの中心が道の上にあるか */
export const onRoad = (c: Course, p: Point) => roadNear(c, p).edge <= 0;

/** その場所の地面（森の中は草むらとして扱う） */
export function surfaceAt(c: Course, p: Point): keyof typeof SURFACES {
  const r = roadNear(c, p);
  if (r.edge > 0) return "grass";
  return c.ice.some((z) => r.index >= z.from && r.index <= z.to) ? "ice" : "road";
}

// ---------------------------------------------------------------------------
// 何周したか
// ---------------------------------------------------------------------------

/**
 * 周回のようす。lap：まわり終えた数、cp：この周で通った見はり所の数（道のりの 1/4・2/4・3/4 の3か所）。
 * 見はり所を順に通ってからスタート・ゴールの線をこえると1周（逆まわりでは数えない）
 */
export interface LapState {
  lap: number;
  cp: number;
  /** 進んだ割合（0〜LAPS）。順位をくらべるのに使う */
  progress: number;
}

export const startLap = (): LapState => ({ lap: 0, cp: 0, progress: 0 });

/** ボールが道の index 番めの近くにいるときの、周回のようすを進める */
export function lapStep(c: Course, s: LapState, index: number): LapState {
  if (s.lap >= LAPS) return s;
  const n = c.path.length - 1;
  const f = index / n;
  let { lap, cp } = s;
  // 次の見はり所（1/4・2/4・3/4）を通ったか。見はり所から少し先までのあいだにいれば通ったことにする
  if (cp < 3 && f >= (cp + 1) / 4 && f < (cp + 1) / 4 + 0.12) cp++;
  // 3か所通ったあとでスタート・ゴールの線をこえたら1周
  if (cp === 3 && f < 0.1) {
    lap++;
    cp = 0;
  }
  if (lap >= LAPS) return { lap, cp: 0, progress: LAPS };
  // 進んだ割合：この周で通った見はり所の分と、そこから先の分（次の見はり所まで）
  const within = cp === 0 && f > 0.5 ? 0 : Math.max(0, Math.min(0.25, f - cp / 4));
  return { lap, cp, progress: lap + cp / 4 + within };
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

export type BallEvent = "boost" | "bump" | null;

/**
 * ボールを dt 秒すすめる。tilt は傾き（-1〜1。x は右が下がると正、y は手前が下がると正）。
 * slow が true なら（うんち・かみなり）出せる速さが落ちる。ダッシュ板・くいに当たったら event
 */
export function stepBall(c: Course, b: Ball, tilt: Point, dt: number, slow = false): { ball: Ball; event: BallEvent } {
  const f = SURFACES[surfaceAt(c, b)];
  const cap = f.cap * (slow ? SLOW_FACTOR : 1);
  let event: BallEvent = null;
  let vx = b.vx + tilt.x * f.accel * dt;
  let vy = b.vy + tilt.y * f.accel * dt;
  const keep = Math.max(0, 1 - f.friction * dt);
  vx *= keep;
  vy *= keep;
  // 傾けて出せるのは cap まで。それより速かったとき（ダッシュのあとなど）は、少しずつ cap までおそくなる
  const sp = Math.hypot(vx, vy);
  const allowed = Math.max(cap, Math.hypot(b.vx, b.vy) * (1 - f.decay * dt));
  if (sp > allowed) {
    vx *= allowed / sp;
    vy *= allowed / sp;
  }
  // ダッシュ板：矢印の向きにいきおいをつける
  for (const o of c.boosts) {
    if (dist(b, o) > BOOST_R) continue;
    const a = vx * o.dx + vy * o.dy;
    if (a < BOOST_SPEED) {
      if (a < BOOST_SPEED * 0.8) event = "boost";
      vx += o.dx * (BOOST_SPEED - a);
      vy += o.dy * (BOOST_SPEED - a);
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
    const keepAt = c.width / 2 + GRASS_BAND;
    x = near.at.x + near.out.x * keepAt;
    y = near.at.y + near.out.y * keepAt;
    const vn = vx * near.out.x + vy * near.out.y;
    if (vn > 0) {
      vx -= (1 + EDGE_BOUNCE) * vn * near.out.x;
      vy -= (1 + EDGE_BOUNCE) * vn * near.out.y;
    }
  }
  return { ball: { x, y, vx, vy }, event };
}

/** アイテムのダッシュ：今進んでいる向き（止まっていれば道の進む向き）に BOOST_SPEED のいきおいをつける */
export function dash(c: Course, b: Ball): Ball {
  let dx = b.vx;
  let dy = b.vy;
  let l = Math.hypot(dx, dy);
  if (l < 0.05) {
    const i = nearest(c, b).index;
    const p = c.path[i];
    const q = c.path[i + 1];
    dx = q.x - p.x;
    dy = q.y - p.y;
    l = Math.hypot(dx, dy) || 1;
  }
  return { ...b, vx: (dx / l) * BOOST_SPEED, vy: (dy / l) * BOOST_SPEED };
}

/** うんちを落としたボールと、うんちとのすきま（ボールのすぐうしろに、少しだけはなして置く） */
export const MUD_GAP = 0.005;

/**
 * うんちを落とす場所：ボールのすぐうしろ（今進んでいる向きの反対。止まっていれば道の進む向きの反対）。
 * ボールの中心から ballR + MUD_R + MUD_GAP はなす。森の中（ボールが入れない所）には置かない
 */
export function mudSpot(c: Course, b: Point & { vx?: number; vy?: number }): Point {
  let dx = b.vx ?? 0;
  let dy = b.vy ?? 0;
  let l = Math.hypot(dx, dy);
  if (l < 0.05) {
    const i = nearest(c, b).index;
    const n = c.path.length - 1;
    const p = c.path[(i - 1 + n) % n];
    const q = c.path[(i + 1) % n];
    dx = q.x - p.x;
    dy = q.y - p.y;
    l = Math.hypot(dx, dy) || 1;
  }
  const back = c.ballR + MUD_R + MUD_GAP;
  let spot = { x: b.x - (dx / l) * back, y: b.y - (dy / l) * back };
  // 森の中なら、ボールが入れる所（草むらのふち）までもどす
  const near = roadNear(c, spot);
  const keepAt = c.width / 2 + GRASS_BAND;
  if (near.edge > GRASS_BAND) spot = { x: near.at.x + near.out.x * keepAt, y: near.at.y + near.out.y * keepAt };
  return { x: r4(spot.x), y: r4(spot.y) };
}

/** アイテムの箱から出るアイテム。前の人ほどダッシュとうんち、うしろの人ほどかみなりが出やすい（r：0〜1の乱数、rank：0 が1位、players：人数） */
export function rollItem(r: number, rank: number, players: number): ItemKind {
  if (players <= 1) return r < 0.6 ? "dash" : "mud";
  const behind = rank / (players - 1); // 0（1位）〜1（最下位）
  const thunder = 0.1 + behind * 0.4;
  const dashP = (1 - thunder) * 0.55;
  return r < thunder ? "thunder" : r < thunder + dashP ? "dash" : "mud";
}

// ---------------------------------------------------------------------------
// ゲームの進め方
// ---------------------------------------------------------------------------

export const allReady = (s: TiltState) => s.ready.every((r) => r);

export function createInitialState(options: TiltOptions, _seed: number, players: number, names: string[] = []): TiltState {
  const n = Math.max(1, Math.min(6, Math.round(players) || 1));
  const courseId = clampCourse(options?.course);
  const course = makeCourse(courseId);
  return {
    names: Array.from({ length: n }, (_, i) => names[i] || HUMAN_NAMES[i]),
    courseId,
    course,
    ready: Array(n).fill(false),
    pos: Array.from({ length: n }, () => ({ ...course.start })),
    winner: null,
    stats: Array(n).fill(null),
    muds: [],
    nextMud: 0,
    thunders: [],
  };
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round = (v: number) => Math.round(v * 1000) / 1000;
const clampPoint = (x: number, y: number) => ({ x: round(Math.max(0, Math.min(1, x))), y: round(Math.max(0, Math.min(HEIGHT, y))) });

/** 送られてきた記録を、おかしな値をはじいて整える（だめなら null） */
export function cleanStats(v: unknown): TiltStats | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const keys = ["grass", "bumps", "boosts", "items", "progress"] as const;
  if (!keys.every((k) => finite(o[k]) && (o[k] as number) >= 0)) return null;
  const n = (k: (typeof keys)[number], max: number) => Math.min(max, Math.round(o[k] as number));
  return { grass: n("grass", 3_600_000), bumps: n("bumps", 9999), boosts: n("boosts", 9999), items: n("items", 9999), progress: n("progress", 1000) };
}
const withStats = (state: TiltState, player: number, st: unknown) => {
  const c = cleanStats(st);
  return c ? state.stats.map((q, i) => (i === player ? c : q)) : state.stats;
};

export function applyAction(state: TiltState, action: TiltAction, player: number): ApplyResult<TiltState> {
  if (state.winner) return { ok: false, reason: "もう終わっています" };
  if (!(player >= 0 && player < state.ready.length)) return { ok: false, reason: "このゲームの人ではありません" };
  if (action?.type === "ready") return { ok: true, state: { ...state, ready: state.ready.map((r, i) => r || i === player) } };
  if (!allReady(state)) return { ok: false, reason: "まだスタートしていません" };
  switch (action?.type) {
    case "pos": {
      if (!finite(action.x) || !finite(action.y)) return { ok: false, reason: "場所がおかしいです" };
      const p = clampPoint(action.x, action.y);
      return { ok: true, state: { ...state, pos: state.pos.map((q, i) => (i === player ? p : q)), stats: withStats(state, player, action.st) } };
    }
    case "goal": {
      if (!finite(action.ms) || action.ms < 0) return { ok: false, reason: "タイムがおかしいです" };
      return { ok: true, state: { ...state, winner: { seat: player, ms: Math.round(action.ms) }, stats: withStats(state, player, action.st) } };
    }
    case "mud": {
      if (!finite(action.x) || !finite(action.y)) return { ok: false, reason: "場所がおかしいです" };
      const mud = { id: state.nextMud, ...clampPoint(action.x, action.y), by: player };
      return { ok: true, state: { ...state, muds: [...state.muds, mud].slice(-MAX_MUDS), nextMud: state.nextMud + 1 } };
    }
    case "hit": {
      if (!state.muds.some((m) => m.id === action.id)) return { ok: false, reason: "そのうんちはもうありません" };
      return { ok: true, state: { ...state, muds: state.muds.filter((m) => m.id !== action.id) } };
    }
    case "thunder":
      return { ok: true, state: { ...state, thunders: [...state.thunders, player] } };
    default:
      return { ok: false, reason: "その操作はできません" };
  }
}

export const seconds = (ms: number) => (ms / 1000).toFixed(1);

export function getResult(s: TiltState): GameResult | null {
  if (!s.winner) return null;
  const { seat, ms } = s.winner;
  const reason = s.names.length > 1 ? `${s.names[seat]}が${seconds(ms)}秒で${LAPS}周ゴール！` : `${LAPS}周 ${seconds(ms)}秒でゴール！`;
  return { winner: seat, winners: [seat], reason, details: statLines(s) };
}

/** 何周めか（記録の progress 0〜1000 から） */
export function lapLabel(progress: number): string {
  const p = (progress / 1000) * LAPS;
  if (p >= LAPS) return "ゴール";
  return `${Math.floor(p) + 1}周め`;
}

/** 結果に出す、みんなの記録（ゲームの難しさを調べるため） */
export function statLines(s: TiltState): string[] {
  const order = s.names
    .map((_, i) => i)
    .sort((a, b) => {
      if (s.winner?.seat === a) return -1;
      if (s.winner?.seat === b) return 1;
      return (s.stats[b]?.progress ?? 0) - (s.stats[a]?.progress ?? 0);
    });
  return order.map((i) => {
    const st = s.stats[i];
    const who = s.names.length > 1 ? `${s.names[i]}：` : "";
    const pct = Math.round((st?.progress ?? 0) / 10);
    const head = s.winner?.seat === i ? `${seconds(s.winner.ms)}秒でゴール` : `${lapLabel(st?.progress ?? 0)}（レースの${pct}%）`;
    if (!st) return `${who}${head}`;
    return `${who}${head}／草むら${seconds(st.grass)}秒／くい${st.bumps}回／ダッシュ板${st.boosts}回／アイテム${st.items}回`;
  });
}
