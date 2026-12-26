import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ブロック陣取り：形のちがうブロック12個ずつを、順番に盤に置いていく。
 * 最初のブロックは自分の角のマスにかかるように置く。2個目からは、自分のブロックと「角だけ」でくっつくように置く（辺でくっついてはだめ）。
 * ほかの人のブロックとは、辺でくっついてもよい。置けなくなった人は終わり。みんな置けなくなったら、置いたマスの数が多い人の勝ち
 */
export const SIZES: Record<number, number> = { 2: 12, 3: 13, 4: 14 };
export const sizeOf = (players: number) => SIZES[players] ?? 14;

/** ブロックの形（[行, 列] のマス） */
export const PIECES: [number, number][][] = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[0, 1], [0, 2], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
  [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
  [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
];

/** 向き（0〜3 回転、4〜7 は裏返してから回転）。左上をそろえたマス */
export function orient(piece: number, o: number): [number, number][] {
  let cells = PIECES[piece].map(([r, c]) => [r, c] as [number, number]);
  if (o >= 4) cells = cells.map(([r, c]) => [r, -c]);
  for (let k = 0; k < o % 4; k++) cells = cells.map(([r, c]) => [c, -r]);
  const r0 = Math.min(...cells.map(([r]) => r));
  const c0 = Math.min(...cells.map(([, c]) => c));
  return cells.map(([r, c]) => [r - r0, c - c0] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
/** その形の真ん中に近いマス（置くときに指で押すマス） */
export function anchorOf(cells: [number, number][]): [number, number] {
  const mr = cells.reduce((a, [r]) => a + r, 0) / cells.length;
  const mc = cells.reduce((a, [, c]) => a + c, 0) / cells.length;
  return cells.reduce((b, x) => (Math.hypot(x[0] - mr, x[1] - mc) < Math.hypot(b[0] - mr, b[1] - mc) ? x : b));
}

export interface BlocksState extends PartyBase {
  size: number;
  /** マスごとに置いた席（空は -1） */
  board: number[];
  /** 席ごとに、まだ置いていないブロック */
  left: number[][];
  /** もう置けない席 */
  out: boolean[];
  turn: number;
  moves: number;
  last: { seat: number; cells: number[] } | null;
}
export type BlocksAction = { type: "place"; piece: number; o: number; at: number };

export const isOver = (s: BlocksState) => s.out.every(Boolean);
/** 角が奥（上）にある席。画面では盤を180度回して、自分の角を手前に見せる */
export const startsFar = (seat: number, players: number) => seat < (players === 2 ? 1 : 2);
/** 席の角のマス。2人のときは向かい合わせの角、3〜4人は左上から時計回り */
export const cornerOf = (size: number, seat: number, players: number) =>
  (players === 2 ? [0, size * size - 1] : [0, size - 1, size * size - 1, size * size - size])[seat];
export const scoresOf = (s: BlocksState) => Array.from({ length: s.players }, (_, p) => s.board.filter((v) => v === p).length);

/** at のマスに向き o で置いたときのマス（盤からはみ出したら null） */
export function cellsAt(size: number, piece: number, o: number, at: number): number[] | null {
  const shape = orient(piece, o);
  const [ar, ac] = anchorOf(shape);
  const r0 = Math.floor(at / size) - ar;
  const c0 = (at % size) - ac;
  const out: number[] = [];
  for (const [r, c] of shape) {
    const rr = r0 + r;
    const cc = c0 + c;
    if (rr < 0 || cc < 0 || rr >= size || cc >= size) return null;
    out.push(rr * size + cc);
  }
  return out;
}

export function canPlace(s: BlocksState, seat: number, cells: number[]): boolean {
  const n = s.size;
  if (cells.some((i) => s.board[i] !== -1)) return false;
  const mine = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && s.board[r * n + c] === seat;
  const first = !s.board.includes(seat);
  if (first) return cells.includes(cornerOf(n, seat, s.players));
  let corner = false;
  for (const i of cells) {
    const r = Math.floor(i / n);
    const c = i % n;
    if (mine(r - 1, c) || mine(r + 1, c) || mine(r, c - 1) || mine(r, c + 1)) return false;
    if (mine(r - 1, c - 1) || mine(r - 1, c + 1) || mine(r + 1, c - 1) || mine(r + 1, c + 1)) corner = true;
  }
  return corner;
}

/** 置ける置き方を全部（same な形は1つにまとめる） */
export function placementsOf(s: BlocksState, seat: number, stopAtFirst = false): { action: BlocksAction; cells: number[] }[] {
  const out: { action: BlocksAction; cells: number[] }[] = [];
  for (const piece of s.left[seat]) {
    const seen = new Set<string>();
    for (let o = 0; o < 8; o++) {
      const key = JSON.stringify(orient(piece, o));
      if (seen.has(key)) continue;
      seen.add(key);
      for (let at = 0; at < s.size * s.size; at++) {
        const cells = cellsAt(s.size, piece, o, at);
        if (cells && canPlace(s, seat, cells)) {
          out.push({ action: { type: "place", piece, o, at }, cells });
          if (stopAtFirst) return out;
        }
      }
    }
  }
  return out;
}

/** 次に置ける人へ（置けない人は終わりにする） */
function advance(s: BlocksState, from: number): BlocksState {
  let out = [...s.out];
  let seat = from;
  for (let k = 0; k < s.players; k++) {
    seat = nextSeat(s, seat);
    if (!out[seat] && placementsOf({ ...s, out }, seat, true).length) return { ...s, out, turn: seat };
    out = out.map((v, i) => (i === seat ? true : v));
  }
  return { ...s, out, turn: -1 };
}

export const rules = defineRules<BlocksState, BlocksAction, Record<string, never>>({
  id: "blocks",
  name: "ブロック陣取り",
  category: "line",
  description: "形のちがうブロックを、自分のブロックと角だけでくっつけて置いていく。たくさん置けた人の勝ち",
  howToPlay: [
    `形のちがうブロックを${PIECES.length}個ずつ持っています。順番に1個ずつ盤に置きます（回したり裏返したりできます）。`,
    "最初のブロックは、自分の色の角のマスにかかるように置きます。",
    "2個目からは、自分のブロックと「角だけ」でくっつくように置きます。自分のブロックと辺でくっついてはいけません（ほかの人のブロックとは、くっついてもかまいません）。",
    "置けなくなった人はそこで終わり。みんな置けなくなったら、置いたマスの数が多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const size = sizeOf(base.players);
    return {
      ...base,
      size,
      board: Array(size * size).fill(-1),
      left: Array.from({ length: base.players }, () => PIECES.map((_, i) => i)),
      out: Array(base.players).fill(false),
      turn: 0,
      moves: 0,
      last: null,
    };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "place" || !s.left[player].includes(a.piece) || !Number.isInteger(a.o) || a.o < 0 || a.o > 7 || !Number.isInteger(a.at))
      return { ok: false, reason: "その置き方はできません" };
    const cells = cellsAt(s.size, a.piece, a.o, a.at);
    if (!cells || !canPlace(s, player, cells)) return { ok: false, reason: "そこには置けません" };
    const board = s.board.map((v, i) => (cells.includes(i) ? player : v));
    const left = s.left.map((l, i) => (i === player ? l.filter((p) => p !== a.piece) : l));
    const next: BlocksState = { ...s, board, left, moves: s.moves + 1, last: { seat: player, cells } };
    return { ok: true, state: advance(next, player) };
  }),
  getResult: (s) => (isOver(s) ? rankResult(scoresOf(s), (i) => labelOf(s.names, i), "マス", "置いたマスの数") : null),
  // CPU（テスト用）：大きいブロックを先に、真ん中へ広がるように、ほかの人の角をふさぐように置く
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const n = s.size;
    const mid = (n - 1) / 2;
    return pickBest(
      placementsOf(s, p),
      (m) => {
        const spread = m.cells.reduce((a, i) => a - Math.hypot(Math.floor(i / n) - mid, (i % n) - mid), 0) / m.cells.length;
        return m.cells.length * 10 + spread + rand() * 3;
      },
      rand,
    ).action;
  },
});
