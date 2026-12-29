/** 村攻めバトルの CPU：村を選ぶ・部隊を選ぶ（実際に戦わせてみて比べる）・部隊を出す。どれも決定的 */
import { seededRandom } from "../../platform/random";
import type { CpuLevel } from "../../platform/types";
import {
  AROUND, BATTLE_TICKS, LIGHTNING, brokenPercent, canAdd, cellAt, copySide, damageShare, dropUnit, findTarget, GIANT, HEAL, FREEZE, inRange, isEdge, isNear, isSpell, startSide, stepSide, UNIT_ROOM, UNITS,
  type Army, type Side,
} from "./battle";
import { autoVillage, fillVillage, GRID, type Village } from "./village";

/** kinds の中からでたらめに、枠いっぱいまで足す（余れば、ほかの部隊も）。魔法も同じ */
function fill(a: Army, kinds: number[], spells: number[], rand: () => number): Army {
  const all = UNITS.map((_, k) => k);
  for (const from of [kinds, all.filter((k) => !isSpell(k)), spells, all.filter(isSpell)])
    for (;;) {
      const can = from.filter((k) => canAdd(a, k));
      if (!can.length) break;
      a[can[Math.floor(rand() * can.length)]]++;
    }
  return a;
}
/** 部隊をランダムに選ぶ（部隊は2〜3種類を中心に、魔法は1〜2種類を中心に） */
export function randomArmy(rand: () => number): Army {
  const pick = (n: number, from: number, to: number) => Array.from({ length: n }, () => from + Math.floor(rand() * (to - from)));
  return fill(UNITS.map(() => 0), pick(2 + Math.floor(rand() * 2), 0, LIGHTNING), pick(1 + Math.floor(rand() * 2), LIGHTNING, UNITS.length), rand);
}

/** 攻める向き（上・右・下・左）。選んだ部隊から決まるので、選ぶときに試したのと同じ向きから攻める */
const sideOf = (army: Army) => army.reduce((sum, n, k) => sum + n * (k + 1), 0) % 4;
const EDGES = [0, 1, 2, 3].map((d) =>
  Array.from({ length: GRID * GRID }, (_, c) => c).filter((c) => {
    const x = c % GRID;
    const y = Math.floor(c / GRID);
    return isEdge(c) && [y === 0, x === GRID - 1, y === GRID - 1, x === 0][d];
  }),
);
/** 魔法を落とすとよいマスと、その値打ち（同じ魔法がもう効いている分は数えない） */
export function bestSpell(s: Side, kind: number): { cell: number; value: number } {
  const same = s.spells.filter((b) => b.kind === kind);
  const power = UNITS[kind].damage;
  /** マスごとの値打ち：雷は施設に与える攻撃、氷は部隊が届くところにいる施設、回復は減っている体力 */
  const worth: number[] = Array(GRID * GRID).fill(0);
  if (kind === HEAL) for (const u of s.units) worth[cellAt(u.x, u.y)] += same.some((b) => isNear(b.cell, cellAt(u.x, u.y))) ? 0 : UNITS[u.kind].hp - u.hp;
  else
    for (const g of s.guns) {
      const on = same.filter((b) => isNear(b.cell, g.cell)).length;
      if (kind === LIGHTNING) worth[g.cell] = Math.min(power, Math.max(0, s.hp[g.cell] - on * power));
      else if (on === 0 && s.units.some((u) => inRange(s, g, u))) worth[g.cell] = 1;
    }
  let best = { cell: GRID + 1, value: 0 };
  for (let cell = 0; cell < GRID * GRID; cell++) {
    if (isEdge(cell)) continue;
    const value = AROUND.reduce((sum, d) => sum + worth[cell + d], 0);
    if (value > best.value) best = { cell, value };
  }
  return best;
}
/** この値打ちになったら落とす */
const SPELL_WHEN: Record<number, number> = { [LIGHTNING]: 1, [HEAL]: 200, [FREEZE]: 2 };

/** 次に出すものと場所（今はなければ null）。よいところがあれば魔法、次に固い巨人、あとは順に、向き from の行ける一番近い場所へ */
export function nextDrop(s: Side, army: Army, from = sideOf(army)): { kind: number; cell: number } | null {
  for (let kind = LIGHTNING; kind < UNITS.length; kind++) {
    if (!(s.stock[kind] > 0)) continue;
    const { cell, value } = bestSpell(s, kind);
    if (value >= SPELL_WHEN[kind]) return { kind, cell };
  }
  const kind = s.stock[GIANT] > 0 ? GIANT : s.stock.findIndex((n, k) => n > 0 && !isSpell(k));
  if (kind < 0) return null;
  let best = { cell: 0, cost: Infinity };
  // 向きを決めた辺から。そこから行けなければ、ほかの辺も見る
  for (let k = 0; k < 4 && best.cost === Infinity; k++) {
    for (const cell of EDGES[(from + k) % 4]) {
      if ((cell + s.nextId) % 2) continue; // 同じところに固まらないように、1つおき
      const cost = findTarget(s.land, kind, cell)?.cost ?? Infinity;
      if (cost < best.cost) best = { cell, cost };
    }
  }
  return { kind, cell: best.cell };
}

/** その部隊でその村を攻めた結果（大きいほどよく攻めた）。every ごとに1つ、向き from から出す */
export function tryAttack(v: Village, army: Army, every = 8, from = sideOf(army)): { score: number; side: Side; tick: number } {
  const s = copySide(startSide(v, army));
  let tick = 0;
  while (tick < BATTLE_TICKS && s.doneAt < 0) {
    if (tick % every === 0) {
      const d = nextDrop(s, army, from);
      if (d) dropUnit(s, d.kind, d.cell, tick);
    }
    stepSide(s, ++tick);
  }
  return { score: brokenPercent(s) * 1000 + damageShare(s), side: s, tick };
}

/** 相性を確かめるときの、試しの部隊：1種類だけを枠いっぱいと、回復1つ・氷1つ（魔法なしだと、魔法があるときの強さとずれる） */
export const trialArmy = (kind: number): Army => UNITS.map((u, k) => (k === kind ? Math.floor(UNIT_ROOM / u.cost) : k === HEAL || k === FREEZE ? 1 : 0));
/** その部隊で、4つの向きから1回ずつ攻めた結果の合計 */
export const trialScore = (v: Village, kind: number) => EDGES.reduce((sum, _, from) => sum + tryAttack(v, trialArmy(kind), 8, from).score, 0);
/** その村に相性のよいもの（「おまかせ」で選ぶ）：1種類ずつ4つの向きから攻めてみて、合わせて一番よくこわした部隊2種類。3×3マスに施設が3つ以上固まっていれば、雷も */
export function goodUnits(v: Village): number[] {
  const scores = UNITS.map((_, k) => (isSpell(k) ? -1 : trialScore(v, k)));
  const good = UNITS.map((_, k) => k)
    .sort((a, b) => scores[b] - scores[a] || a - b)
    .slice(0, 2);
  return bestSpell(startSide(v, []), LIGHTNING).value >= UNITS[LIGHTNING].damage * 3 ? [...good, LIGHTNING] : good;
}

/** 罠の見えない相手の村に、ありそうな場所へ罠を仮に置いた村（罠がないつもりで試すと、どの部隊でも全部こわせてしまい、差が分からない） */
const guessTraps = (v: Village, rand: () => number) => [fillVillage(v, rand), fillVillage(v, rand)];
const scoreOn = (list: Village[], a: Army) => list.reduce((sum, v) => sum + tryAttack(v, a).score, 0);
/** 部隊を tries 通り作り、一番よく攻めたもの */
function bestArmy(list: Village[], tries: number, make: () => Army): Army {
  let best = make();
  if (tries === 1) return best;
  let bestV = scoreOn(list, best);
  for (let i = 1; i < tries; i++) {
    const a = make();
    const value = scoreOn(list, a);
    if (value > bestV) {
      best = a;
      bestV = value;
    }
  }
  return best;
}

/** 強さごとの、試してみる部隊の数と、比べる村の数 */
const ARMY_TRIES = [1, 2, 14] as const;
const VILLAGE_TRIES = [1, 3, 8] as const;

export function cpuArmy(v: Village, seed: number, level: CpuLevel): Army {
  const rand = seededRandom(seed);
  return bestArmy(guessTraps(v, rand), ARMY_TRIES[level], () => randomArmy(rand));
}

/** 村を選ぶ：いくつか作り、いろいろな部隊で攻めてみて、一番守れたもの */
export function cpuVillage(seed: number, level: CpuLevel): Village {
  const rand = seededRandom(seed);
  const list = Array.from({ length: VILLAGE_TRIES[level] }, () => autoVillage(rand));
  if (list.length === 1) return list[0];
  const armies = Array.from({ length: 4 }, () => randomArmy(rand));
  const weak = list.map((v) => armies.reduce((sum, a) => sum + tryAttack(v, a).score, 0));
  return list[weak.indexOf(Math.min(...weak))];
}

/** 「おまかせ」で比べる部隊の数 */
const AUTO_TRIES = 4;
/** 「おまかせ」の部隊：その村が得意なものを中心にいくつか作り、一番よく攻めたもの */
export function autoArmy(v: Village, rand: () => number): Army {
  const list = guessTraps(v, rand);
  const good = goodUnits(list[0]);
  return bestArmy(list, AUTO_TRIES, () => fill(UNITS.map(() => 0), good.filter((k) => !isSpell(k)), good.filter(isSpell), rand));
}
