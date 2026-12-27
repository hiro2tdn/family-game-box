/** 村攻めバトルの村：壁と施設を置く決まりと、「おまかせ」の村作り（画面・CPU・ルールで共通） */
import { shuffled } from "../../platform/random";

/** 村は SIZE×SIZE マス。戦いでは、まわりに部隊を出す外側の1マスがつく（GRID×GRID マス） */
export const SIZE = 8;
export const GRID = SIZE + 2;

export const EMPTY = 0;
export const CASTLE = 1;
export const CANNON = 2;
export const BOW = 3;
export const MORTAR = 4;
export const AIRGUN = 5;
export const WALL = 6;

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
  /** 一緒に当たった部隊が1人ふえるごとに、1発が強くなる量（固まった部隊ほど痛い） */
  crowd: number;
  ground: boolean;
  air: boolean;
}
const land = { hp: 0, damage: 0, wait: 0, range: 0, min: 0, splash: 0, crowd: 0, ground: false, air: false };
/** 置けるもの（番号は上の定数。0 は空き） */
export const ITEMS: readonly ItemKind[] = [
  { ...land, name: "空き", note: "", count: 0 },
  { ...land, name: "城", note: "一番大事。こわされると40%。必ず1つ置く", count: 1, hp: 1400 },
  { name: "大砲", note: "一発が重く、まわりにも少し当たる。空には撃てない", count: 2, hp: 460, damage: 42, wait: 10, range: 250, min: 0, splash: 90, crowd: 0, ground: true, air: false },
  { name: "弓やぐら", note: "地上にも空にも撃てる。固いゴーレムは苦手", count: 2, hp: 450, damage: 16, wait: 5, range: 280, min: 0, splash: 0, crowd: 0, ground: true, air: true },
  { name: "迫撃砲", note: "まとめて当たり、敵が固まっているほど強い。すぐ近くと空には撃てない", count: 2, hp: 420, damage: 26, wait: 20, range: 380, min: 150, splash: 170, crowd: 10, ground: true, air: false },
  { name: "対空砲", note: "コウモリにまとめて当たり、群れているほど強い。地上には撃てない", count: 1, hp: 420, damage: 32, wait: 8, range: 300, min: 0, splash: 130, crowd: 5, ground: false, air: true },
  { ...land, name: "壁", note: "敵を足止めし、空いている道へ誘導する。剣士にはすぐこわされる", count: 25, hp: 300 },
];
/** こわされると点になるもの（城と施設） */
export const isBuilding = (item: number) => item >= CASTLE && item <= AIRGUN;
export const isDefense = (item: number) => item >= CANNON && item <= AIRGUN;

/** 村（マスごとの置いたもの。左上から横に） */
export type Village = number[];

/** 2つのマスがとなり（ななめも）か、同じか */
const touching = (c: number, d: number) => Math.max(Math.abs((c % SIZE) - (d % SIZE)), Math.abs(Math.floor(c / SIZE) - Math.floor(d / SIZE))) < 2;
/** マス c に施設を置くと、ほかの施設とくっつくか */
const isCrowded = (v: Village, c: number) => v.some((x, d) => d !== c && isDefense(x) && touching(c, d));

export const countOf = (v: Village, item: number) => v.filter((x) => x === item).length;

/** 村の形が正しいか（だめなら理由） */
export function villageError(v: unknown): string | null {
  if (!Array.isArray(v) || v.length !== SIZE * SIZE || v.some((x) => !Number.isInteger(x) || x < 0 || x >= ITEMS.length)) return "その操作はできません";
  if (v.filter((x) => x === CASTLE).length !== 1) return "城は1つ置きます";
  if (ITEMS.some((k, item) => item !== EMPTY && countOf(v, item) > k.count)) return "数が多すぎます";
  return null;
}

/** まだ置いていない数 */
export const restOf = (v: Village, item: number) => ITEMS[item].count - countOf(v, item);
/** 施設が全部置いてあるか（壁は余ってもよい） */
export const isReady = (v: Village) => ITEMS.every((_, item) => !isDefense(item) || restOf(v, item) === 0);

/** 1マスに置いた村（置けなければ null）。城を置くと、前の城はなくなる。城の上にはほかのものを置けない */
export function put(v: Village, cell: number, item: number): Village | null {
  if (v[cell] === item || v[cell] === CASTLE) return null;
  const out = v.map((x, i) => (i === cell ? item : item === CASTLE && x === CASTLE ? EMPTY : x));
  return villageError(out) === null ? out : null;
}

/** まだ置いていない施設と壁を、空いているマスに置いた村（「おまかせ」と、時間がきたとき） */
export function fillVillage(village: Village, rand: () => number): Village {
  const v = [...village];
  const castle = v.indexOf(CASTLE);
  const far = (c: number) => Math.max(Math.abs((c % SIZE) - (castle % SIZE)), Math.abs(Math.floor(c / SIZE) - Math.floor(castle / SIZE)));
  const cells = shuffled(Array.from({ length: SIZE * SIZE }, (_, c) => c), rand);
  // 施設：なるべく城の近くへ。爆弾でまとめてこわされないように、くっつけない
  const spots = [...cells.filter((c) => far(c) === 2 || far(c) === 3), ...cells];
  const kinds = [CANNON, BOW, MORTAR, AIRGUN];
  // 1つずつ順番に。2つめからは、その次の回で置く
  const order = Array.from({ length: Math.max(...kinds.map((k) => ITEMS[k].count)) }, () => kinds).flat();
  for (const kind of order) {
    if (restOf(v, kind) <= 0) continue;
    const c = spots.find((x) => v[x] === EMPTY && !isCrowded(v, x)) ?? spots.find((x) => v[x] === EMPTY || v[x] === WALL);
    if (c !== undefined) v[c] = kind;
  }
  // 壁：城のまわりをぐるっと（ところどころ空くこともある）、それから施設のまわり
  const ring = cells.filter((c) => far(c) === 1).slice(Math.floor(rand() * 3));
  const outer = cells.filter((c) => far(c) > 1 && isCrowded(v, c));
  for (const c of [...ring, ...outer]) if (v[c] === EMPTY && restOf(v, WALL) > 0) v[c] = WALL;
  return v;
}
/** 「おまかせ」の村 */
export function autoVillage(rand: () => number): Village {
  const inner = () => 2 + Math.floor(rand() * (SIZE - 4));
  const castle = inner() * SIZE + inner();
  return fillVillage(Array.from({ length: SIZE * SIZE }, (_, c) => (c === castle ? CASTLE : EMPTY)), rand);
}
