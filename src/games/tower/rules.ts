import { labelOf, partyBase, partyRules, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * タワーバトル：みんなが自分の陣地に塔を建てて守りながら、ほかの人の陣地へ敵を送る。最後まで残った人の勝ち。
 *
 * 時間の進め方：ゲームの時計は state.tick（1秒に TICKS_PER_SEC）。サーバーは自分では時計を進めない。
 * どの操作にも「そのスマホの時計の時刻」（at）がついていて、サーバーはそこまで進めてから操作をする。操作がないときは、
 * 画面が tick を送って進める。advance は状態だけで決まり、乱数も使わないので、届くまでの間は画面が同じ計算で先を見せられる。
 * 数は全部整数（どの端末でも同じ結果になる）。道のりは 1マス = CELL
 */
export const TICKS_PER_SEC = 10;
export const COLS = 7;
export const ROWS = 7;
export const CELL = 100;
/** 1つの操作で進められる時間の上限（3秒）。画面が先を見せるのもここまで */
export const LEAD_MAX = 30;

export const LIVES = 20;
export const START_COINS = 200;
export const START_INCOME = 25;
/** 収入が入る間かく（5秒） */
export const INCOME_TICKS = 50;
/** 敵の波が来る間かく（15秒）と、最初の波までの時間 */
export const WAVE_TICKS = 150;
export const FIRST_WAVE = 100;
/** この時間（5分）をすぎると、敵が急に強くなる */
export const RUSH_AT = 3000;
/** この時間（8分）で終わり。残っている人は、残りのハートで順位を決める */
export const TIME_LIMIT = 4800;
/** 並んで待っている敵が出てくる間かく */
const SPAWN_GAP = 4;
/** 1つの陣地で並んで待てる敵の数（これより多くは、送っても入らない） */
const QUEUE_MAX = 40;
export const LEVELS = 3;
/** 売ると戻る割合（％） */
const SELL_RATE = 70;

export interface TowerKind {
  name: string;
  note: string;
  cost: number;
  damage: number;
  /** 次に撃つまでの時間 */
  wait: number;
  /** 届く長さ */
  range: number;
  /** まわりにも当たる広さ（0 はねらった敵だけ） */
  splash: number;
  /** 当たると遅くなる時間 */
  slow: number;
}
export const TOWERS: readonly TowerKind[] = [
  { name: "弓", note: "速く撃つ", cost: 50, damage: 11, wait: 8, range: 190, splash: 0, slow: 0 },
  { name: "大砲", note: "まとめて", cost: 90, damage: 16, wait: 16, range: 170, splash: 90, slow: 0 },
  { name: "氷", note: "遅くする", cost: 70, damage: 4, wait: 10, range: 160, splash: 60, slow: 14 },
  { name: "雷", note: "強い一発", cost: 130, damage: 62, wait: 22, range: 260, splash: 0, slow: 0 },
];

export interface EnemyKind {
  name: string;
  hp: number;
  /** 1ティックに進む長さ */
  speed: number;
  /** お城に入られると減るハート */
  hurt: number;
  /** 倒した人がもらうコイン */
  prize: number;
  /** 送る値段・1回に送る数・送ると増える収入・次に送れるまでの時間 */
  cost: number;
  count: number;
  income: number;
  wait: number;
}
export const ENEMIES: readonly EnemyKind[] = [
  { name: "スライム", hp: 30, speed: 9, hurt: 1, prize: 3, cost: 25, count: 2, income: 1, wait: 10 },
  { name: "ハチ", hp: 16, speed: 14, hurt: 1, prize: 2, cost: 45, count: 4, income: 2, wait: 20 },
  { name: "カメ", hp: 110, speed: 6, hurt: 2, prize: 7, cost: 70, count: 1, income: 3, wait: 25 },
  { name: "ゴーレム", hp: 520, speed: 5, hurt: 6, prize: 30, cost: 260, count: 1, income: 11, wait: 150 },
];

/** 道の曲がり角（列, 行）。上から入り、最後がお城。どの道も長さは同じ */
const MAPS: readonly (readonly [number, number])[][] = [
  [[1, 0], [1, 2], [5, 2], [5, 4], [1, 4], [1, 6], [5, 6]],
  [[5, 0], [5, 1], [1, 1], [1, 3], [5, 3], [5, 5], [1, 5], [1, 6]],
  [[1, 0], [1, 5], [3, 5], [3, 1], [5, 1], [5, 6]],
];
/** 道のマスの番号（入り口からお城まで） */
export const PATHS: readonly number[][] = MAPS.map((corners) => {
  const cells = [corners[0][1] * COLS + corners[0][0]];
  for (let k = 1; k < corners.length; k++) {
    let [x, y] = corners[k - 1];
    const [tx, ty] = corners[k];
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x);
      y += Math.sign(ty - y);
      cells.push(y * COLS + x);
    }
  }
  return cells;
});
/** お城までの道のり */
export const pathLength = (map: number) => (PATHS[map].length - 1) * CELL;

/** 道のり d のところの場所（マスの真ん中が CELL の倍数）。入り口より前は、入り口の上 */
export function placeAt(map: number, d: number): { x: number; y: number } {
  const path = PATHS[map];
  const at = (i: number) => ({ x: (path[i] % COLS) * CELL, y: Math.floor(path[i] / COLS) * CELL });
  if (d <= 0) return { x: at(0).x, y: at(0).y + d };
  const i = Math.min(path.length - 2, Math.floor(d / CELL));
  const f = Math.min(CELL, d - i * CELL) / CELL;
  const a = at(i);
  const b = at(i + 1);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

export interface Tower {
  cell: number;
  kind: number;
  /** 0〜LEVELS−1 */
  level: number;
  /** 次に撃てる時刻 */
  ready: number;
  /** 最後に撃った時刻と、ねらった場所（画面で見せる。まだなら -100） */
  shot: number;
  x: number;
  y: number;
}
export interface Enemy {
  id: number;
  kind: number;
  hp: number;
  max: number;
  /** 進んだ道のり */
  d: number;
  /** この時刻まで遅い */
  slow: number;
  /** 送ってきた席（波の敵は -1） */
  from: number;
}
export interface Field {
  coins: number;
  income: number;
  lives: number;
  /** アウトになった時刻（残っていれば -1） */
  outAt: number;
  towers: Tower[];
  enemies: Enemy[];
  /** これから出てくる敵（前から順に） */
  queue: { kind: number; hp: number; from: number }[];
  /** 次の敵が出られる時刻 */
  nextSpawn: number;
  /** 敵の種類ごとの、次に送れる時刻 */
  sendReady: number[];
  /** 送った敵の数（結果に出す） */
  sent: number;
  nextId: number;
}
export interface TowerState extends PartyBase {
  tick: number;
  map: number;
  fields: Field[];
}
export type TowerAction =
  | { type: "tick"; at: number }
  | { type: "build"; at: number; cell: number; kind: number }
  | { type: "upgrade"; at: number; cell: number }
  | { type: "sell"; at: number; cell: number }
  | { type: "send"; at: number; kind: number };

export const isOut = (f: Field) => f.outAt >= 0;
export const alive = (s: TowerState) => s.fields.flatMap((f, p) => (isOut(f) ? [] : [p]));
export const isOver = (s: TowerState) => alive(s).length <= 1 || s.tick >= TIME_LIMIT;

/** 今までに来た波の数 */
export const waveAt = (tick: number) => (tick < FIRST_WAVE ? 0 : Math.floor((tick - FIRST_WAVE) / WAVE_TICKS) + 1);
/** 敵の体力の倍率（％）。波ごとに増え、RUSH_AT をすぎると急に増える */
export function powerAt(tick: number): number {
  const w = waveAt(tick);
  const rush = Math.max(0, w - waveAt(RUSH_AT));
  return 100 + w * 10 + w * w * 2 + rush * rush * 60;
}
/** 送った敵の体力の割合（％）。人数が多いほど何人もから届くので、その分弱くする */
const sentPower = (players: number) => [100, 100, 100, 62, 46][players] ?? 46;

/** 波 w（1から）で来る敵の種類（みんな同じ） */
export function waveOf(w: number): number[] {
  const out: number[] = [];
  const add = (kind: number, n: number) => {
    for (let i = 0; i < n; i++) out.push(kind);
  };
  if (w % 5 === 0) add(3, Math.floor(w / 10) + (w >= 10 ? 0 : 1));
  if (w % 3 === 0) add(2, 1 + Math.floor(w / 4));
  if (w % 3 === 2) add(1, 3 + Math.floor(w / 2));
  if (w % 3 !== 2) add(0, 4 + Math.floor(w / 2));
  return out;
}

export const damageOf = (kind: number, level: number) => Math.floor((TOWERS[kind].damage * [10, 22, 46][level]) / 10);
export const rangeOf = (kind: number, level: number) => TOWERS[kind].range + level * 15;
const slowOf = (kind: number, level: number) => TOWERS[kind].slow + level * 5;
/** 次の強さにする値段（一番強ければ null） */
export const upgradeCost = (t: { kind: number; level: number }): number | null => (t.level >= LEVELS - 1 ? null : Math.floor((TOWERS[t.kind].cost * [110, 220][t.level]) / 100));
/** 売ると戻るコイン */
export function sellPrice(t: { kind: number; level: number }): number {
  let paid = TOWERS[t.kind].cost;
  for (let l = 0; l < t.level; l++) paid += upgradeCost({ kind: t.kind, level: l })!;
  return Math.floor((paid * SELL_RATE) / 100);
}

const copyField = (f: Field): Field => ({
  ...f,
  towers: f.towers.map((t) => ({ ...t })),
  enemies: f.enemies.map((e) => ({ ...e })),
  queue: f.queue.slice(),
  sendReady: f.sendReady.slice(),
});

/** 陣地を1ティック進める（f を書き換える） */
function stepField(f: Field, map: number, tick: number) {
  const goal = pathLength(map);
  if (f.queue.length && tick >= f.nextSpawn) {
    const q = f.queue.shift()!;
    f.enemies.push({ id: f.nextId++, kind: q.kind, hp: q.hp, max: q.hp, d: -50, slow: 0, from: q.from });
    f.nextSpawn = tick + SPAWN_GAP;
  }
  for (const e of f.enemies) {
    const speed = ENEMIES[e.kind].speed;
    e.d += tick < e.slow ? Math.ceil(speed / 2) : speed;
    if (e.d >= goal) {
      f.lives -= ENEMIES[e.kind].hurt;
      e.hp = 0;
    }
  }
  f.enemies = f.enemies.filter((e) => e.hp > 0);
  if (f.lives <= 0) {
    f.lives = 0;
    f.outAt = tick;
    f.enemies = [];
    f.queue = [];
    return;
  }
  if (!f.enemies.length) return;
  const spots = f.enemies.map((e) => placeAt(map, e.d));
  for (const t of f.towers) {
    if (tick < t.ready) continue;
    const tx = (t.cell % COLS) * CELL;
    const ty = Math.floor(t.cell / COLS) * CELL;
    const range = rangeOf(t.kind, t.level);
    // 届く敵のうち、一番お城に近い敵をねらう（氷は、まだ遅くなっていない敵を先に）
    let best = -1;
    let bestV = -Infinity;
    for (let i = 0; i < f.enemies.length; i++) {
      const e = f.enemies[i];
      if (e.hp <= 0) continue;
      const dx = spots[i].x - tx;
      const dy = spots[i].y - ty;
      if (dx * dx + dy * dy > range * range) continue;
      const v = e.d - (TOWERS[t.kind].slow > 0 && tick < e.slow ? 100000 : 0);
      if (v > bestV) {
        best = i;
        bestV = v;
      }
    }
    if (best < 0) continue;
    const kind = TOWERS[t.kind];
    const damage = damageOf(t.kind, t.level);
    t.ready = tick + kind.wait;
    t.shot = tick;
    t.x = Math.round(spots[best].x);
    t.y = Math.round(spots[best].y);
    for (let i = 0; i < f.enemies.length; i++) {
      const e = f.enemies[i];
      if (e.hp <= 0) continue;
      const dx = spots[i].x - spots[best].x;
      const dy = spots[i].y - spots[best].y;
      if (i !== best && !(kind.splash > 0 && dx * dx + dy * dy <= kind.splash * kind.splash)) continue;
      e.hp -= damage;
      if (kind.slow > 0) e.slow = Math.max(e.slow, tick + slowOf(t.kind, t.level));
      if (e.hp <= 0) f.coins += ENEMIES[e.kind].prize;
    }
  }
  f.enemies = f.enemies.filter((e) => e.hp > 0);
}

/** 時刻 to まで進めた状態（元の状態は書き換えない）。勝負がついたらそこで止まる */
export function advance(s: TowerState, to: number): TowerState {
  if (to <= s.tick || isOver(s)) return s;
  const next: TowerState = { ...s, fields: s.fields.map(copyField) };
  while (next.tick < to && !isOver(next)) {
    const tick = ++next.tick;
    const wave = tick >= FIRST_WAVE && (tick - FIRST_WAVE) % WAVE_TICKS === 0 ? waveOf(waveAt(tick)) : [];
    const power = powerAt(tick);
    for (const f of next.fields) {
      if (isOut(f)) continue;
      if (tick % INCOME_TICKS === 0) f.coins += f.income;
      for (const kind of wave) f.queue.push({ kind, hp: Math.floor((ENEMIES[kind].hp * power) / 100), from: -1 });
      stepField(f, next.map, tick);
    }
  }
  return next;
}

/** 結果の並び：長く残った人が上。最後まで残った人どうしは、残りのハートの多い人が上 */
const placeOf = (s: TowerState) => s.fields.map((f) => (isOut(f) ? f.outAt : TIME_LIMIT + 1 + f.lives));
export const clockText = (tick: number) => {
  const sec = Math.floor(tick / TICKS_PER_SEC);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

const no = (reason: string) => ({ ok: false as const, reason });
const isIndex = (v: unknown, n: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n;

export const rules = defineRules<TowerState, TowerAction, Record<string, never>>({
  id: "tower",
  name: "タワーバトル",
  description: "塔を建てて自分の城を守りながら、ほかの人の陣地へ敵を送りこむ。最後まで残った人の勝ち",
  category: "speed",
  howToPlay: [
    "みんな自分の陣地で同時に遊びます。敵は道を歩いて城に向かい、着くとハートが減ります。ハートがなくなったらアウトで、最後まで残った人の勝ち。",
    "守る：道の横の空いたマスを押すと、コインで塔が建ちます。塔を押すと、強くしたり売ったりできます。弓は速く撃ち、大砲はまとめて攻撃、氷は敵を遅くし、雷は強い一発を撃ちます。",
    "攻める：下の敵のボタンを押すと、ほかの人全員の陣地へ敵を送ります。送るほど、5秒ごとに入るコイン（収入）も増えます。",
    "時間がたつほど敵は強くなり、5分をすぎると一気に強くなります。8分たったら、残りのハートが多い人の勝ち。",
    "上に並ぶほかの人の陣地を押すと、大きく見られます。道の形はゲームごとに変わりますが、みんな同じです。",
  ],
  ...partyRules(),
  realtime: true,
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return {
      ...base,
      tick: 0,
      map: Math.floor(seededRandom(mixSeed(seed, 1))() * PATHS.length),
      fields: Array.from({ length: base.players }, () => ({
        coins: START_COINS,
        income: START_INCOME,
        lives: LIVES,
        outAt: -1,
        towers: [],
        enemies: [],
        queue: [],
        nextSpawn: 0,
        sendReady: ENEMIES.map(() => 0),
        sent: 0,
        nextId: 0,
      })),
    };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return no("ゲームはもう終わっています");
    if (!s.fields[player] || isOut(s.fields[player])) return no("もうアウトになりました");
    if (!a || typeof a.at !== "number" || !Number.isInteger(a.at)) return no("その操作はできません");
    const now = advance(s, Math.min(a.at, s.tick + LEAD_MAX));
    if (a.type === "tick") return a.at > s.tick ? { ok: true, state: now } : no("もう進んでいます");
    // 進めている間に勝負がついた・アウトになったら、操作はせずに時間だけ進める
    if (isOver(now) || isOut(now.fields[player])) return { ok: true, state: now };
    const change = (f: Partial<Field>) => ({ ok: true as const, state: { ...now, fields: now.fields.map((x, p) => (p === player ? { ...x, ...f } : x)) } });
    const f = now.fields[player];
    switch (a.type) {
      case "build": {
        if (!isIndex(a.cell, COLS * ROWS) || !isIndex(a.kind, TOWERS.length) || PATHS[now.map].includes(a.cell)) return no("そこには建てられません");
        if (f.towers.some((t) => t.cell === a.cell)) return no("もう塔があります");
        const cost = TOWERS[a.kind].cost;
        if (f.coins < cost) return no("コインが足りません");
        return change({ coins: f.coins - cost, towers: [...f.towers, { cell: a.cell, kind: a.kind, level: 0, ready: now.tick + 5, shot: -100, x: 0, y: 0 }] });
      }
      case "upgrade":
      case "sell": {
        const t = f.towers.find((x) => x.cell === a.cell);
        if (!t) return no("そこに塔はありません");
        if (a.type === "sell") return change({ coins: f.coins + sellPrice(t), towers: f.towers.filter((x) => x !== t) });
        const cost = upgradeCost(t);
        if (cost === null) return no("これ以上強くできません");
        if (f.coins < cost) return no("コインが足りません");
        return change({ coins: f.coins - cost, towers: f.towers.map((x) => (x === t ? { ...t, level: t.level + 1 } : x)) });
      }
      case "send": {
        if (!isIndex(a.kind, ENEMIES.length)) return no("その操作はできません");
        const kind = ENEMIES[a.kind];
        if (now.tick < f.sendReady[a.kind]) return no("まだ送れません");
        if (f.coins < kind.cost) return no("コインが足りません");
        const hp = Math.floor((kind.hp * powerAt(now.tick) * sentPower(now.players)) / 10000);
        const more = Array.from({ length: kind.count }, () => ({ kind: a.kind, hp, from: player }));
        return {
          ok: true,
          state: {
            ...now,
            fields: now.fields.map((x, p) => {
              if (p !== player) return isOut(x) ? x : { ...x, queue: [...x.queue, ...more.slice(0, Math.max(0, QUEUE_MAX - x.queue.length))] };
              return {
                ...x,
                coins: x.coins - kind.cost,
                income: x.income + kind.income,
                sent: x.sent + kind.count,
                sendReady: x.sendReady.map((r, k) => (k === a.kind ? now.tick + kind.wait : r)),
              };
            }),
          },
        };
      }
      default:
        return no("その操作はできません");
    }
  },
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : alive(s)),
  quietAction: (a) => a?.type === "tick",
  getResult: (s) =>
    isOver(s)
      ? rankResult(placeOf(s), (i) => labelOf(s.names, i), "", s.tick >= TIME_LIMIT ? "時間切れ（残りのハートの数）" : "長く残った順", false, (v) =>
          v > TIME_LIMIT ? `最後まで残った（ハート${v - TIME_LIMIT - 1}）` : `${clockText(v)}でアウト`,
        )
      : null,
  // 自動で遊ぶ（テスト用）
  cpuAction: (s, player, seed) => autoPlay(s, player, seededRandom(seed), 0.35),
});

/** 建てるとよい順（道のマスが届く範囲にたくさんあるマス） */
export function goodCells(map: number): number[] {
  const path = PATHS[map];
  const cover = (c: number) =>
    path.filter((p) => ((p % COLS) - (c % COLS)) ** 2 + (Math.floor(p / COLS) - Math.floor(c / COLS)) ** 2 <= 3.3).length;
  return Array.from({ length: COLS * ROWS }, (_, c) => c)
    .filter((c) => !path.includes(c))
    .sort((a, b) => cover(b) - cover(a) || a - b);
}

/**
 * 自動で遊ぶ人の1手。greed は、使うコインのうち敵を送るのに使う割合（0〜1。だいたい）。買えるものがなければ時間を少し進める
 */
export function autoPlay(s: TowerState, player: number, rand: () => number, greed: number): TowerAction {
  const f = s.fields[player];
  const at = s.tick;
  const wait: TowerAction = { type: "tick", at: at + 5 };
  const onTowers = f.towers.reduce((sum, t) => sum + sellPrice(t), 0) / (SELL_RATE / 100);
  // 送った敵に使ったコイン（収入の増えた分から、だいたい）
  const onSending = (f.income - START_INCOME) * 24;
  if (f.towers.length >= 3 && onSending < greed * (onSending + onTowers)) {
    const can = ENEMIES.flatMap((k, i) => (f.coins >= k.cost && at >= f.sendReady[i] ? [i] : []));
    return can.length ? { type: "send", at, kind: can[Math.floor(rand() * can.length)] } : wait;
  }
  const up = f.towers.filter((t) => (upgradeCost(t) ?? Infinity) <= f.coins);
  if (up.length && f.towers.length >= 5 && rand() < 0.7) return { type: "upgrade", at, cell: up[Math.floor(rand() * up.length)].cell };
  const free = goodCells(s.map).filter((c) => !f.towers.some((t) => t.cell === c));
  const kind = [0, 1, 2, 0, 3, 1, 3][f.towers.length % 7];
  if (free.length && f.coins >= TOWERS[kind].cost) return { type: "build", at, cell: free[0], kind };
  return wait;
}
