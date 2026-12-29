/** 村攻めバトルの村：壁と施設を置く決まりと、「おまかせ」の村作り（画面・CPU・ルールで共通） */
import { shuffled } from "../../platform/random";

/** 村は SIZE×SIZE マス。戦いでは、まわりに部隊を出す外側の1マスがつく（GRID×GRID マス） */
export const SIZE = 8;
export const GRID = SIZE + 2;

export const EMPTY = 0;
export const CASTLE = 1;
export const CANNON = 2;
export const ARCHER_TOWER = 3;
export const MORTAR = 4;
export const AIRGUN = 5;
export const WALL = 6;
export const WIZARD_TOWER = 7;
/** 送風機（上向き。右・下・左向きは 11・12・13。数は合わせて数える） */
export const SWEEPER = 8;
/** ここからは罠：1回だけはたらく。相手には見えない。攻撃されず、点にもならない */
export const BOMB_TRAP = 9;
export const AIR_BOMB = 10;

export interface ItemKind {
  name: string;
  note: string;
  /** 1つの村に置く数（みんな同じ。置き方だけで差がつく） */
  count: number;
  hp: number;
  /** 1発の強さ（0 は撃たない） */
  damage: number;
  /** 次に撃つまでの時間（10 で1秒） */
  wait: number;
  /** 届く長さ（1マス = 100）。min より近い相手には撃てない */
  range: number;
  min: number;
  /** まわりにも当たる広さ */
  splash: number;
  ground: boolean;
  air: boolean;
}
const land = { hp: 0, damage: 0, wait: 0, range: 0, min: 0, splash: 0, ground: false, air: false };
const sweeper: ItemKind = { name: "送風機", note: "攻撃はせず、向いている側の空の敵をまとめて押し戻す。置いたあと、押すたびに向きが変わる", count: 2, hp: 410, damage: 0, wait: 30, range: 550, min: 0, splash: 0, ground: false, air: true };
/** 置けるもの（番号は上の定数。0 は空き） */
export const ITEMS: readonly ItemKind[] = [
  { ...land, name: "空き", note: "", count: 0 },
  { ...land, name: "城", note: "一番大事。こわされると40%。必ず1つ置く", count: 1, hp: 1430 },
  { name: "大砲", note: "地上の敵1体を撃つ。空には撃てない", count: 2, hp: 460, damage: 23, wait: 8, range: 270, min: 0, splash: 0, ground: true, air: false },
  { name: "弓やぐら", note: "地上にも空にも、遠くから1体ずつ撃つ", count: 2, hp: 450, damage: 6, wait: 5, range: 300, min: 0, splash: 0, ground: true, air: true },
  { name: "迫撃砲", note: "ゆっくり撃つ範囲攻撃。固まった地上の敵に強い。すぐ近くは撃てない", count: 2, hp: 420, damage: 80, wait: 50, range: 330, min: 120, splash: 150, ground: true, air: false },
  { name: "対空砲", note: "空の敵1体に、とても強い攻撃。地上には撃てない", count: 1, hp: 420, damage: 80, wait: 10, range: 260, min: 0, splash: 0, ground: false, air: true },
  { ...land, name: "壁", note: "地上の敵を足止めする。敵は、近い道が空いていれば通り、遠回りなら壁をこわす", count: 25, hp: 600 },
  { name: "魔法の塔", note: "地上にも空にも届く範囲攻撃。固まった敵に強いが、遠くまでは届かない", count: 2, hp: 420, damage: 18, wait: 13, range: 230, min: 0, splash: 110, ground: true, air: true },
  sweeper,
  { ...land, name: "爆弾", note: "見えない罠。地上の敵が近づくと爆発する。固まって踏むと、まとめて大きな傷を受ける", count: 3, damage: 290, range: 100, splash: 160, ground: true },
  { ...land, name: "対空爆弾", note: "見えない罠。空の敵が近づくと爆発する。固まって近づくと、まとめて大きな傷を受ける", count: 3, damage: 180, range: 150, splash: 190, air: true },
  sweeper,
  sweeper,
  sweeper,
];
/** こわされると点になるもの（城と施設） */
export const isSweeper = (item: number) => item === SWEEPER || item > AIR_BOMB;
/** 送風機の向き（0 上・1 右・2 下・3 左） */
export const dirOf = (item: number) => (item > AIR_BOMB ? item - AIR_BOMB : 0);
/** その向きの送風機 */
export const sweeperOf = (dir: number) => (dir % 4 === 0 ? SWEEPER : AIR_BOMB + (dir % 4));
/** 向きの違う送風機を、同じものとして数える */
const baseOf = (item: number) => (isSweeper(item) ? SWEEPER : item);
export const isDefense = (item: number) => (item >= CANNON && item <= AIRGUN) || item === WIZARD_TOWER || isSweeper(item);
export const isBuilding = (item: number) => item === CASTLE || isDefense(item);
export const isTrap = (item: number) => item === BOMB_TRAP || item === AIR_BOMB;
/** 相手から見た村（罠は空きに見える） */
export const seenVillage = (v: Village): Village => v.map((x) => (isTrap(x) ? EMPTY : x));

/** 村（マスごとの置いたもの。左上から横に） */
export type Village = number[];

/** 2つのマスがとなり（ななめも）か、同じか */
const touching = (c: number, d: number) => Math.max(Math.abs((c % SIZE) - (d % SIZE)), Math.abs(Math.floor(c / SIZE) - Math.floor(d / SIZE))) < 2;
/** マス c に施設を置くと、ほかの施設とくっつくか */
const isCrowded = (v: Village, c: number) => v.some((x, d) => d !== c && isDefense(x) && touching(c, d));

/** 戦いのマス（GRID×GRID の、外側でないところ）から、村のマスの番号へ */
export const toCell = (cell: number) => (Math.floor(cell / GRID) - 1) * SIZE + (cell % GRID) - 1;
export const toCells = (list: { cell: number }[]) => list.map((x) => toCell(x.cell));

export const countOf = (v: Village, item: number) => v.filter((x) => baseOf(x) === baseOf(item)).length;

/** 村の形が正しいか（だめなら理由） */
export function villageError(v: unknown): string | null {
  if (!Array.isArray(v) || v.length !== SIZE * SIZE || v.some((x) => !Number.isInteger(x) || x < 0 || x >= ITEMS.length)) return "その操作はできません";
  if (v.filter((x) => x === CASTLE).length !== 1) return "城は1つ置きます";
  if (ITEMS.some((k, item) => item !== EMPTY && countOf(v, item) > k.count)) return "数が多すぎます";
  return null;
}

/** まだ置いていない数 */
export const restOf = (v: Village, item: number) => ITEMS[item].count - countOf(v, item);
/** 施設が全部置いてあるか（壁と罠は余ってもよい） */
export const isReady = (v: Village) => ITEMS.every((_, item) => !isDefense(item) || restOf(v, item) === 0);

/** 城 castle から見て、マス c が村の外を向く向き（送風機を置いたときの、はじめの向き） */
export function outward(c: number, castle: number): number {
  const dx = (c % SIZE) - (castle % SIZE);
  const dy = Math.floor(c / SIZE) - Math.floor(castle / SIZE);
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

/** 1マスに置いた村（置けなければ null）。城を置くと、前の城はなくなる。城の上にはほかのものを置けない */
export function put(v: Village, cell: number, item: number): Village | null {
  if (v[cell] === item || v[cell] === CASTLE) return null;
  const out = v.map((x, i) => (i === cell ? item : item === CASTLE && x === CASTLE ? EMPTY : x));
  return villageError(out) === null ? out : null;
}

/** まだ置いていない施設と壁と罠を、空いているマスに置いた村（「おまかせ」と、時間がきたとき） */
export function fillVillage(village: Village, rand: () => number): Village {
  const v = [...village];
  const castle = v.indexOf(CASTLE);
  const far = (c: number) => Math.max(Math.abs((c % SIZE) - (castle % SIZE)), Math.abs(Math.floor(c / SIZE) - Math.floor(castle / SIZE)));
  const cells = shuffled(Array.from({ length: SIZE * SIZE }, (_, c) => c), rand);
  // 施設：なるべく城の近くへ。雷でまとめてこわされないように、くっつけない
  const spots = [...cells.filter((c) => far(c) === 2 || far(c) === 3), ...cells];
  const kinds = [CANNON, ARCHER_TOWER, MORTAR, AIRGUN, WIZARD_TOWER, SWEEPER];
  // 1つずつ順番に。2つめからは、その次の回で置く
  const order = Array.from({ length: Math.max(...kinds.map((k) => ITEMS[k].count)) }, () => kinds).flat();
  for (const kind of order) {
    if (restOf(v, kind) <= 0) continue;
    const c = spots.find((x) => v[x] === EMPTY && !isCrowded(v, x)) ?? spots.find((x) => v[x] === EMPTY || v[x] === WALL);
    if (c !== undefined) v[c] = kind === SWEEPER ? sweeperOf(outward(c, castle)) : kind;
  }
  // 壁：城のまわりをぐるっと（ところどころ空くこともある）、それから施設のまわり
  const ring = cells.filter((c) => far(c) === 1).slice(Math.floor(rand() * 3));
  const outer = cells.filter((c) => far(c) > 1 && isCrowded(v, c));
  for (const c of [...ring, ...outer]) if (v[c] === EMPTY && restOf(v, WALL) > 0) v[c] = WALL;
  // 罠：敵が通りそうな、城のまわりのすき間と施設のそばへ
  const near = cells.filter((c) => far(c) === 1 || isCrowded(v, c));
  for (const kind of [BOMB_TRAP, AIR_BOMB, BOMB_TRAP, AIR_BOMB, BOMB_TRAP, AIR_BOMB]) {
    if (restOf(v, kind) <= 0) continue;
    const c = [...near, ...cells].find((x) => v[x] === EMPTY);
    if (c !== undefined) v[c] = kind;
  }
  return v;
}
/** 「おまかせ」の村 */
export function autoVillage(rand: () => number): Village {
  const inner = () => 2 + Math.floor(rand() * (SIZE - 4));
  const castle = inner() * SIZE + inner();
  return fillVillage(Array.from({ length: SIZE * SIZE }, (_, c) => (c === castle ? CASTLE : EMPTY)), rand);
}
