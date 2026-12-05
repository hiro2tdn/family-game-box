import type { ApplyResult, GameResult } from "../../platform/types";
import type { Boost, Course, ItemKind, Level, Point, TiltAction, TiltOptions, TiltState, TiltStats } from "./types";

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
  /** 氷。すべって止まりにくく、曲がりにくい */
  ice: { accel: 0.5, friction: 0.05, cap: 1, decay: 0.3 },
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

export const LEVELS: { value: Level; label: string }[] = [
  { value: "easy", label: "やさしい" },
  { value: "normal", label: "ふつう" },
  { value: "hard", label: "むずかしい" },
];
/** 道幅、カーブのでこぼこの強さ、ギミックとアイテムの箱の場所の数 */
export const LEVEL_SPEC: Record<Level, { width: number; wiggle: number; boosts: number; ice: number; bumpers: number; items: number }> = {
  easy: { width: 0.2, wiggle: 0.22, boosts: 2, ice: 0, bumpers: 2, items: 2 },
  normal: { width: 0.14, wiggle: 0.32, boosts: 2, ice: 1, bumpers: 3, items: 2 },
  hard: { width: 0.1, wiggle: 0.4, boosts: 3, ice: 2, bumpers: 5, items: 3 },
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
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

// ---------------------------------------------------------------------------
// コースを作る
// ---------------------------------------------------------------------------

/** コースを作る（シードとむずかしさから決まる） */
export function makeCourse(seed: number, level: Level): Course {
  const key = `${seed}:${level}`;
  const hit = courseCache.get(key);
  if (hit) return hit;
  let c = buildTrack(seed, level, 0);
  for (let i = 1; i < 40 && !separated(c); i++) c = buildTrack(seed, level, i);
  c = { ...c, ...makeGimmicks(c, seed, level) };
  // ゲームは履歴から何度も作り直すので、同じコースは覚えておく
  if (courseCache.size > 20) courseCache.clear();
  courseCache.set(key, c);
  return c;
}
const courseCache = new Map<string, Course>();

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
 * ひとまわりの道を作る。まん中から見た角度ごとに、まん中からの距離をなめらかに変える（でこぼこの輪）。
 * 輪なので道が交差することはない。コースいっぱいに広げ、いちばん下の点をスタート・ゴールにする
 */
function buildTrack(seed: number, level: Level, attempt: number): Course {
  const rand = rng((seed ^ 0x5bd1e995) + attempt * 7919);
  const spec = LEVEL_SPEC[level];
  const wiggle = spec.wiggle * Math.max(0.3, 1 - attempt / 25);
  const waves = [2, 3, 4].map((h) => ({ h, a: wiggle * (0.4 + rand() * 0.6) * (h === 2 ? 0.8 : 1), ph: rand() * Math.PI * 2 }));
  const K = 16;
  const pts: Point[] = [];
  for (let i = 0; i < K; i++) {
    const th = (i / K) * Math.PI * 2;
    let r = 1 + (rand() - 0.5) * wiggle * 0.5;
    for (const w of waves) r += w.a * Math.sin(w.h * th + w.ph);
    r = Math.max(0.35, r);
    pts.push({ x: Math.cos(th) * r, y: Math.sin(th) * r });
  }
  let line = smoothLoop(pts, 24);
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

/**
 * ギミックとアイテムの箱を道に置く。スタート・ゴールの線のそばには置かない。
 * ギミックどうしは道のりで 0.18 以上（くいは 0.08 以上）はなす
 */
function makeGimmicks(c: Course, seed: number, level: Level): Pick<Course, "boosts" | "ice" | "bumpers" | "itemBoxes"> {
  const rand = rng((seed ^ 0x6a09e667) + 31);
  const spec = LEVEL_SPEC[level];
  const n = c.path.length - 1;
  const used: [number, number][] = [];
  const take = (from: number, to: number, gap: number): boolean => {
    if (from < 25 || to > n - 25) return false;
    if (used.some(([a, b]) => from < b + gap && to > a - gap)) return false;
    used.push([from, to]);
    return true;
  };
  const tangent = (i: number) => {
    const a = c.path[Math.max(0, i - 2)];
    const b = c.path[Math.min(n, i + 2)];
    const l = dist(a, b) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const side = (i: number, off: number): Point => {
    const t = tangent(i);
    return { x: r4(c.path[i].x - t.y * off), y: r4(c.path[i].y + t.x * off) };
  };
  const pick = (len: number, gap = 18): number => {
    for (let t = 0; t < 200; t++) {
      const i = Math.floor(rand() * n);
      if (take(i, i + len, gap)) return i;
    }
    return -1;
  };
  // アイテムの箱は、道のりで等間隔に近い所に（道幅いっぱいに2つならべる）
  const itemBoxes: Point[] = [];
  for (let k = 0; k < spec.items; k++) {
    const base = Math.floor((n * (k + 0.5)) / spec.items);
    for (let d = 0; d < 60; d += 3) {
      const i = base + (d % 2 ? d : -d);
      if (take(i, i, 18)) {
        itemBoxes.push(side(i, c.width * 0.22), side(i, -c.width * 0.22));
        break;
      }
    }
  }
  const ice: { from: number; to: number }[] = [];
  for (let k = 0; k < spec.ice; k++) {
    const len = 30 + Math.floor(rand() * 15);
    const i = pick(len);
    if (i >= 0) ice.push({ from: i, to: i + len });
  }
  const boosts: Boost[] = [];
  for (let k = 0; k < spec.boosts; k++) {
    const i = pick(0);
    if (i < 0) continue;
    const t = tangent(i);
    boosts.push({ x: c.path[i].x, y: c.path[i].y, dx: r4(t.x), dy: r4(t.y) });
  }
  const bumpers: Point[] = [];
  for (let k = 0; k < spec.bumpers; k++) {
    const i = pick(0, 8);
    if (i >= 0) bumpers.push(side(i, c.width * 0.22 * (rand() < 0.5 ? 1 : -1)));
  }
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

/** うんちを落としたボールと、うんちとのすきま（落とした瞬間に自分が当たらないように） */
export const MUD_GAP = 0.04;

/**
 * うんちを落とす場所：ボールから道を少しもどった所（道の進む向きのうしろ）。
 * 道のまん中からのずれはボールと同じにするが、うんちが道からはみ出さないようにする。
 * ボールの中心から ballR + MUD_R + MUD_GAP 以上はなす
 */
export function mudSpot(c: Course, b: Point): Point {
  const n = c.path.length - 1;
  const i = nearest(c, b).index;
  const tan = (k: number) => {
    const p = c.path[(k - 2 + n) % n];
    const q = c.path[(k + 2) % n];
    const l = dist(p, q) || 1;
    return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
  };
  // 道のまん中からの横のずれ（道の中に収める）
  const t0 = tan(i);
  const lim = Math.max(0, c.width / 2 - MUD_R * 0.6);
  const side = Math.max(-lim, Math.min(lim, (b.x - c.path[i].x) * -t0.y + (b.y - c.path[i].y) * t0.x));
  const need = c.ballR + MUD_R + MUD_GAP;
  let spot = c.path[i];
  for (let k = 1; k < n / 2; k++) {
    const j = (i - k + n) % n;
    const t = tan(j);
    spot = { x: c.path[j].x - t.y * side, y: c.path[j].y + t.x * side };
    if (dist(spot, b) >= need) break;
  }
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
