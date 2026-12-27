/**
 * 村攻めバトルの戦い：部隊と、1つの村が攻められる様子の計算。
 * 状態だけで決まり、乱数は使わない（サーバーと画面が同じ計算をする。rules.ts の advance）。場所は 1マス = CELL の整数
 */
import { CASTLE, GRID, isBuilding, isDefense, ITEMS, SIZE, WALL, type ItemKind, type Village } from "./village";

export const CELL = 100;
/** 1秒に進める回数 */
export const TICKS_PER_SEC = 10;
/** 戦いの時間（90秒） */
export const BATTLE_TICKS = 900;
/** 攻めに連れていける部隊のコストの合計と、魔法のコストの合計（別々の枠） */
export const UNIT_ROOM = 22;
export const SPELL_ROOM = 8;
/** 城をこわしたときの割合（％）。残りは、ほかの施設で同じずつ分ける */
export const CASTLE_SHARE = 40;

export const SWORD = 0;
export const ARCHER = 1;
export const GOLEM = 2;
export const MOLE = 3;
export const BAT = 4;
/** ここからは魔法：部隊と同じようにコインで持っていき、村の中の好きなマスに落とす。効くのは、そのマスと、まわりの8マス */
export const BOMB = 5;
export const HEAL = 6;
export const ICE = 7;
export const isSpell = (kind: number) => kind >= BOMB;
/** 魔法を落としてから、効きはじめるまでの時間 */
export const SPELL_FALL = 6;
/** 効いている時間（爆弾は一度だけで、残りは画面に見せる時間） */
export const SPELL_TIME: Record<number, number> = { [BOMB]: 6, [HEAL]: 50, [ICE]: 80 };
/** 回復が効く間かく */
const HEAL_EVERY = 5;

/** 剣士が壁に与える攻撃の倍率 */
export const WALL_BREAK = 4;

/** 部隊の種類ごとの、壁をこわして進む手間（何マス分の遠回りまでなら、こわさず回り道をするか） */
export const WALL_COST = [5, 16, 12, 1, 1];

export interface UnitKind {
  name: string;
  note: string;
  cost: number;
  hp: number;
  damage: number;
  wait: number;
  /** 1ティックに進む長さ */
  speed: number;
  /** 届く長さ（となりのマスまでなら CELL） */
  range: number;
  /** 受ける攻撃が1発ごとに減る量 */
  armor: number;
}
const spell = { hp: 0, damage: 0, wait: 0, speed: 0, range: 0, armor: 0 };
/** 部隊と魔法（番号は上の定数）。魔法の damage は、爆弾は攻撃、回復は1回に回復する量 */
export const UNITS: readonly UnitKind[] = [
  { name: "剣士", note: "安くてたくさん出せ、壁をすぐこわす", cost: 2, hp: 175, damage: 20, wait: 8, speed: 12, range: CELL, armor: 0 },
  { name: "弓使い", note: "壁の向こうから攻撃できるが、打たれ弱い", cost: 3, hp: 105, damage: 17, wait: 8, speed: 12, range: 240, armor: 0 },
  { name: "ゴーレム", note: "とても固く、施設を先にねらう。大砲が苦手", cost: 7, hp: 600, damage: 40, wait: 14, speed: 7, range: CELL, armor: 8 },
  { name: "モグラ", note: "壁の下を通り、進む間は攻撃されない", cost: 4, hp: 190, damage: 28, wait: 8, speed: 10, range: CELL, armor: 0 },
  { name: "コウモリ", note: "空を飛び、施設を先にねらう。対空砲が苦手", cost: 4, hp: 115, damage: 20, wait: 8, speed: 14, range: CELL, armor: 0 },
  { ...spell, name: "爆弾", note: "3×3マスの施設と壁に、まとめて大きな攻撃。城には効かない", cost: 4, damage: 230 },
  { ...spell, name: "回復", note: "3×3マスの中の味方を、5秒間ずっと回復する", cost: 3, damage: 52 },
  { ...spell, name: "氷", note: "3×3マスの中の施設を、8秒間止める", cost: 2 },
];
/** 部隊（種類ごとの数） */
export type Army = number[];
const costOf = (a: Army, spells: boolean) => a.reduce((sum, n, k) => sum + (isSpell(k) === spells ? n * UNITS[k].cost : 0), 0);
/** 部隊のコストの合計 */
export const unitCost = (a: Army) => costOf(a, false);
/** 魔法のコストの合計 */
export const spellCost = (a: Army) => costOf(a, true);
/** kind をもう1つ選べるか */
export const canAdd = (a: Army, kind: number) => costOf(a, isSpell(kind)) + UNITS[kind].cost <= (isSpell(kind) ? SPELL_ROOM : UNIT_ROOM);
export const NO_UNITS = "部隊を選んでください";
export function armyError(a: unknown): string | null {
  if (!Array.isArray(a) || a.length !== UNITS.length || a.some((n) => !Number.isInteger(n) || n < 0)) return "その操作はできません";
  if (unitCost(a) > UNIT_ROOM || spellCost(a) > SPELL_ROOM) return "コストが枠をこえています";
  if (a.every((n, k) => n === 0 || isSpell(k))) return NO_UNITS;
  return null;
}

export interface Unit {
  id: number;
  kind: number;
  hp: number;
  x: number;
  y: number;
  /** ねらっている建物のマス（決まっていなければ -1） */
  target: number;
  /** これから通るマス（先頭が次） */
  path: number[];
  ready: number;
  /** 最後に攻撃した時刻（画面で見せる） */
  hit: number;
  /** 行ける建物がなくて動けない */
  stuck: boolean;
}
/** 1つの村が攻められている様子 */
export interface Side {
  /** マス（GRID×GRID）ごとの、置いてあるもの。こわれたら 0 */
  land: number[];
  hp: number[];
  /** 施設の、次に撃てる時刻と、最後に撃った場所（land が施設のマスだけ使う） */
  guns: { cell: number; ready: number; shot: number; x: number; y: number }[];
  units: Unit[];
  /** 落とした魔法：マスと、効きはじめる時刻（効きおわるまで残す） */
  spells: { kind: number; cell: number; at: number }[];
  /** まだ出していない部隊（種類ごとの数） */
  stock: Army;
  nextId: number;
  /** はじめの、城のほかの施設の数と、建物の体力の合計 */
  defenses: number;
  full: number;
  /** 全部こわしたか、部隊がいなくなった時刻（まだなら -1） */
  doneAt: number;
}

const xOf = (c: number) => (c % GRID) * CELL;
const yOf = (c: number) => Math.floor(c / GRID) * CELL;
export const cellAt = (x: number, y: number) => Math.round(y / CELL) * GRID + Math.round(x / CELL);
/** 村のマス（SIZE×SIZE）から、戦いのマス（GRID×GRID）へ */
export const toGrid = (c: number) => (Math.floor(c / SIZE) + 1) * GRID + (c % SIZE) + 1;
/** 部隊を出せる、外側のマスか */
export const isEdge = (c: number) => {
  const x = c % GRID;
  const y = Math.floor(c / GRID);
  return x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1;
};

export function startSide(v: Village, army: Army): Side {
  const land = Array(GRID * GRID).fill(0);
  v.forEach((item, c) => (land[toGrid(c)] = item));
  const hp = land.map((item) => ITEMS[item].hp);
  return {
    land,
    hp,
    guns: land.flatMap((item, cell) => (isDefense(item) ? [{ cell, ready: 0, shot: -100, x: 0, y: 0 }] : [])),
    units: [],
    spells: [],
    stock: [...army],
    nextId: 0,
    defenses: land.filter(isDefense).length,
    full: land.reduce((sum, item, c) => sum + (isBuilding(item) ? hp[c] : 0), 0),
    doneAt: -1,
  };
}
export const copySide = (s: Side): Side => ({
  ...s,
  land: s.land.slice(),
  hp: s.hp.slice(),
  guns: s.guns.map((g) => ({ ...g })),
  units: s.units.map((u) => ({ ...u, path: u.path.slice() })),
  spells: s.spells.slice(),
  stock: s.stock.slice(),
});

/** こわした割合（％） */
export function brokenPercent(s: Side): number {
  const left = s.land.filter(isDefense).length;
  const castle = s.land.includes(CASTLE) ? 0 : 1;
  if (s.defenses === 0) return castle * 100;
  return Math.round(castle * CASTLE_SHARE + ((s.defenses - left) / s.defenses) * (100 - CASTLE_SHARE));
}
/** 与えた攻撃の割合（0〜899）。こわした割合が同じときに比べる */
export const damageShare = (s: Side) => Math.floor(((s.full - s.land.reduce((sum, item, c) => sum + (isBuilding(item) ? s.hp[c] : 0), 0)) / Math.max(1, s.full)) * 899);

/** 種類 kind がマス c に入るときの手間（入れなければ Infinity） */
function stepCost(land: number[], kind: number, c: number): number {
  const item = land[c];
  if (isBuilding(item)) return Infinity;
  if (kind === BAT) return 1;
  if (item === WALL) return WALL_COST[kind];
  return 1;
}

/** そのマスと、まわりの8マス（魔法は村の中だけなので、盤の外には出ない） */
export const AROUND = [-GRID - 1, -GRID, -GRID + 1, -1, 0, 1, GRID - 1, GRID, GRID + 1];
const NEAR = [-GRID, 1, GRID, -1];
/** となりのマス（盤の外は入れない） */
const nextTo = (c: number, d: number) => {
  const x = c % GRID;
  if ((d === 1 && x === GRID - 1) || (d === -1 && x === 0)) return -1;
  const n = c + d;
  return n < 0 || n >= GRID * GRID ? -1 : n;
};
const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

/** マス from にいる部隊がねらう建物と、そこまでの道（届く場所がなければ null） */
export function findTarget(land: number[], kind: number, from: number): { target: number; path: number[]; cost: number } | null {
  const all = land.flatMap((item, c) => (isBuilding(item) ? [c] : []));
  // ゴーレムとコウモリは、施設（城のほか）を先に
  const first = kind === GOLEM || kind === BAT ? all.filter((c) => land[c] !== CASTLE) : all;
  const range = UNITS[kind].range;
  if (kind === BAT) {
    let best = -1;
    let bestD = Infinity;
    for (const c of first.length ? first : all) {
      const d = dist2(xOf(from), yOf(from), xOf(c), yOf(c));
      if (d < bestD) {
        best = c;
        bestD = d;
      }
    }
    return best < 0 ? null : { target: best, path: [], cost: Math.sqrt(bestD) / CELL };
  }
  const cost: number[] = Array(GRID * GRID).fill(Infinity);
  const prev: number[] = Array(GRID * GRID).fill(-1);
  const done: boolean[] = Array(GRID * GRID).fill(false);
  cost[from] = 0;
  /** 近い順に広げ、一番先に建物へ届いたところまでの道 */
  let other: { target: number; path: number[]; cost: number } | null = null;
  for (;;) {
    let c = -1;
    for (let i = 0; i < cost.length; i++) if (!done[i] && cost[i] < Infinity && (c < 0 || cost[i] < cost[c])) c = i;
    if (c < 0) return other;
    done[c] = true;
    // 壁の上では立ち止まらない（モグラが地下から出られないように）
    if (land[c] !== WALL) {
      const reach = (list: number[]) => list.find((b) => dist2(xOf(c), yOf(c), xOf(b), yOf(b)) <= range * range);
      const hit: number | undefined = reach(first) ?? (other ? undefined : reach(all));
      if (hit !== undefined) {
        const path: number[] = [];
        for (let k = c; k !== from; k = prev[k]) path.unshift(k);
        const found: { target: number; path: number[]; cost: number } = { target: hit, path, cost: cost[c] };
        if (first.includes(hit)) return found;
        other = found;
      }
    }
    for (const d of NEAR) {
      const n = nextTo(c, d);
      if (n < 0 || done[n]) continue;
      const v = cost[c] + stepCost(land, kind, n);
      if (v < cost[n]) {
        cost[n] = v;
        prev[n] = c;
      }
    }
  }
}

/** (x, y) へ近づける。着いたら true */
function moveTo(u: Unit, x: number, y: number, speed: number): boolean {
  const d = Math.sqrt(dist2(u.x, u.y, x, y));
  if (d <= speed) {
    u.x = x;
    u.y = y;
    return true;
  }
  u.x = Math.round(u.x + ((x - u.x) * speed) / d);
  u.y = Math.round(u.y + ((y - u.y) * speed) / d);
  return false;
}

/** 地下にいて攻撃されないモグラか */
export const isUnder = (u: Unit) => u.kind === MOLE && u.path.length > 0;

/** 出せる場所（魔法は村の中、部隊は村のまわり） */
export const canDrop = (kind: number, cell: number) => isSpell(kind) !== isEdge(cell);
/** 部隊か魔法を1つ出す（s を書き換える） */
export function dropUnit(s: Side, kind: number, cell: number, tick: number) {
  s.stock[kind]--;
  if (isSpell(kind)) {
    s.nextId++;
    s.spells.push({ kind, cell, at: tick + SPELL_FALL });
    return;
  }
  s.units.push({ id: s.nextId++, kind, hp: UNITS[kind].hp, x: xOf(cell), y: yOf(cell), target: -1, path: [], ready: tick + 3, hit: -100, stuck: false });
}

/** マス b と c が、同じか、となり（ななめも）か */
export const isNear = (b: number, c: number) => Math.abs((b % GRID) - (c % GRID)) <= 1 && Math.abs(Math.floor(b / GRID) - Math.floor(c / GRID)) <= 1;
/** 氷で止まっている施設か */
export const isFrozen = (s: Side, cell: number, tick: number) => s.spells.some((b) => b.kind === ICE && tick >= b.at && isNear(b.cell, cell));

/** その施設が、その部隊を撃てるか（場所は見ない） */
const canHit = (item: ItemKind, u: Unit) => u.hp > 0 && !isUnder(u) && (u.kind === BAT ? item.air : item.ground);
/** 施設 g の届くところに、撃てる部隊 u がいるか */
export function inRange(s: Side, g: { cell: number }, u: Unit): boolean {
  const item = ITEMS[s.land[g.cell]];
  const d = dist2(u.x, u.y, xOf(g.cell), yOf(g.cell));
  return canHit(item, u) && d <= item.range * item.range && d >= item.min * item.min;
}

/** 1ティック進める（s を書き換える） */
export function stepSide(s: Side, tick: number) {
  if (s.doneAt >= 0) return;
  const hurt = (cell: number, damage: number) => {
    if (s.hp[cell] <= 0) return;
    s.hp[cell] -= damage;
    if (s.hp[cell] > 0) return;
    s.hp[cell] = 0;
    if (isDefense(s.land[cell])) s.guns = s.guns.filter((g) => g.cell !== cell);
    s.land[cell] = 0;
  };
  const strike = (u: Unit, cell: number) => {
    if (tick < u.ready) return;
    const k = UNITS[u.kind];
    u.ready = tick + k.wait;
    u.hit = tick;
    hurt(cell, k.damage * (u.kind === SWORD && s.land[cell] === WALL ? WALL_BREAK : 1));
  };
  s.spells = s.spells.filter((b) => tick < b.at + SPELL_TIME[b.kind]);
  for (const b of s.spells) {
    if (tick < b.at) continue;
    const power = UNITS[b.kind].damage;
    if (b.kind === BOMB && tick === b.at) for (const d of AROUND) if (s.land[b.cell + d] !== CASTLE) hurt(b.cell + d, power);
    if (b.kind === HEAL && (tick - b.at) % HEAL_EVERY === 0) for (const u of s.units) if (isNear(b.cell, cellAt(u.x, u.y))) u.hp = Math.min(UNITS[u.kind].hp, u.hp + power);
  }
  for (const u of s.units) {
    if (u.stuck) continue;
    const k = UNITS[u.kind];
    if (u.target < 0 || !isBuilding(s.land[u.target])) {
      const found = findTarget(s.land, u.kind, cellAt(u.x, u.y));
      if (!found) {
        u.stuck = true;
        u.path = [];
        continue;
      }
      u.target = found.target;
      u.path = found.path;
    }
    if (u.kind === BAT) {
      const tx = xOf(u.target);
      const ty = yOf(u.target);
      if (dist2(u.x, u.y, tx, ty) <= 70 * 70) strike(u, u.target);
      else moveTo(u, tx, ty, k.speed);
      continue;
    }
    if (u.path.length) {
      const next = u.path[0];
      if (s.land[next] === WALL && u.kind !== MOLE) {
        strike(u, next);
        continue;
      }
      if (moveTo(u, xOf(next), yOf(next), k.speed)) u.path.shift();
      continue;
    }
    // 道の終わりに着いた：マスの真ん中に寄ってから攻撃する
    if (moveTo(u, xOf(cellAt(u.x, u.y)), yOf(cellAt(u.x, u.y)), k.speed)) strike(u, u.target);
  }
  for (const g of s.guns) {
    if (tick < g.ready || isFrozen(s, g.cell, tick)) continue;
    const item = ITEMS[s.land[g.cell]];
    let best: Unit | null = null;
    let bestD = Infinity;
    for (const u of s.units) {
      if (!inRange(s, g, u)) continue;
      const d = dist2(u.x, u.y, xOf(g.cell), yOf(g.cell));
      if (d < bestD) {
        best = u;
        bestD = d;
      }
    }
    if (!best) continue;
    g.ready = tick + item.wait;
    g.shot = tick;
    g.x = best.x;
    g.y = best.y;
    const target = best;
    const struck = s.units.filter((u) => u === target || (item.splash > 0 && canHit(item, u) && dist2(u.x, u.y, g.x, g.y) <= item.splash * item.splash));
    const damage = item.damage + item.crowd * (struck.length - 1);
    for (const u of struck) u.hp -= Math.max(3, damage - UNITS[u.kind].armor);
  }
  s.units = s.units.filter((u) => u.hp > 0);
  // 部隊がもういなくて、使える爆弾もなければ終わり
  const bombs = s.spells.some((b) => b.kind === BOMB && b.at > tick) || (s.stock[BOMB] > 0 && s.guns.length > 0);
  if (!s.land.some(isBuilding) || (!bombs && s.stock.every((n, k) => n === 0 || isSpell(k)) && s.units.every((u) => u.stuck))) s.doneAt = tick;
}

/** 外側のマスのうち、一番近いもの */
export function nearestEdge(cell: number): number {
  if (isEdge(cell)) return cell;
  let best = 0;
  let bestD = Infinity;
  for (let c = 0; c < GRID * GRID; c++) {
    if (!isEdge(c)) continue;
    const d = dist2(xOf(c), yOf(c), xOf(cell), yOf(cell));
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** 魔法を落とすマス（外側を押したら、村の中の一番近いマス） */
export function nearestInside(cell: number): number {
  const fit = (v: number) => Math.max(1, Math.min(GRID - 2, v));
  return fit(Math.floor(cell / GRID)) * GRID + fit(cell % GRID);
}
