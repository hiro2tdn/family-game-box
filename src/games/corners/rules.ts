import { pickBest } from "../../platform/kit/cpu";
import { cornerOf, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * かどつなぎ：いろいろな形のブロックを、順番に盤におく。自分のブロックどうしは「かど」でだけつながってよい（へんがくっつくのはだめ）。
 * さいしょは自分のすみから。おけなくなった人はおやすみ。みんなおけなくなったら、おいたマスの多い人の勝ち
 */
export const G = { cols: 8, rows: 8 };
type Cells = [number, number][];
export const PIECES: Cells[] = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
];
/** ブロックの向き（まわす・うらがえす。同じ形はまとめる） */
export const ORIENTS: Cells[][] = PIECES.map((p) => {
  const seen = new Set<string>();
  const out: Cells[] = [];
  for (let k = 0; k < 8; k++) {
    let cs: Cells = p.map(([r, c]) => (k & 4 ? [c, r] : [r, c]));
    if (k & 1) cs = cs.map(([r, c]) => [r, -c]);
    if (k & 2) cs = cs.map(([r, c]) => [-r, c]);
    const mr = Math.min(...cs.map(([r]) => r));
    const mc = Math.min(...cs.map(([, c]) => c));
    cs = cs.map(([r, c]) => [r - mr, c - mc] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const key = cs.map((x) => x.join(",")).join(";");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cs);
    }
  }
  return out;
});

export interface CornersState extends PartyBase {
  board: number[];
  /** まだ使っていないブロック（席ごと） */
  left: number[][];
  turn: number;
  over: boolean;
  last: number[];
}
export type CornersAction = { type: "place"; piece: number; orient: number; at: number };

/** そのおき方でうまるマス（盤の外ならnull） */
export function cellsOf(piece: number, orient: number, at: number): number[] | null {
  const { r, c } = rcOf(G, at);
  const cs = ORIENTS[piece][orient];
  if (!cs) return null;
  const out: number[] = [];
  for (const [dr, dc] of cs) {
    if (!inGrid(G, r + dr, c + dc)) return null;
    out.push(idxOf(G, r + dr, c + dc));
  }
  return out;
}
export function legal(s: CornersState, p: number, cells: number[] | null): boolean {
  if (!cells || cells.some((i) => s.board[i] !== -1)) return false;
  const first = !s.board.includes(p);
  if (first) return cells.includes(cornerOf(G, p));
  let corner = false;
  for (const i of cells) {
    const { r, c } = rcOf(G, i);
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (inGrid(G, r + dr, c + dc) && s.board[idxOf(G, r + dr, c + dc)] === p) return false;
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) if (inGrid(G, r + dr, c + dc) && s.board[idxOf(G, r + dr, c + dc)] === p) corner = true;
  }
  return corner;
}
export function movesOf(s: CornersState, p: number): CornersAction[] {
  const out: CornersAction[] = [];
  for (const piece of s.left[p]) {
    ORIENTS[piece].forEach((_o, orient) => {
      for (let at = 0; at < G.cols * G.rows; at++) if (legal(s, p, cellsOf(piece, orient, at))) out.push({ type: "place", piece, orient, at });
    });
  }
  return out;
}
export const hasMove = (s: CornersState, p: number) => movesOf(s, p).length > 0;
export const placed = (s: CornersState, p: number) => s.board.filter((b) => b === p).length;

export const rules = defineRules<CornersState, CornersAction, Record<string, never>>({
  id: "corners",
  name: "かどつなぎ",
  category: "board",
  description: "いろいろな形のブロックを、自分のブロックとかどでつなげながらおいていく。たくさんおけた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、のこっているブロックを1つ盤におきます。さいしょのブロックは、自分の色のすみのマスにかかるようにおきます。",
    "2つめからは、自分のブロックと「かど（ななめ）」でつながるようにおきます。自分のブロックと「へん」がくっつくのはだめ。ほかの人のブロックとはくっついてもかまいません。",
    "おけなくなった人はおやすみ。みんなおけなくなったらおわりで、おいたマスの多い人の勝ちです。",
    "画面では、ブロックをえらび、「まわす」で向きを変えて、マスを2回タッチしておきます（1回めはおく場所の見本）。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, board: Array(G.cols * G.rows).fill(-1), left: Array.from({ length: base.players }, () => PIECES.map((_p, k) => k)), turn: 0, over: false, last: [] };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "place" || !s.left[player].includes(a.piece)) return { ok: false, reason: "そのブロックはありません" };
    const cells = cellsOf(a.piece, a.orient, a.at);
    if (!legal(s, player, cells)) return { ok: false, reason: "そこにはおけません" };
    const next: CornersState = {
      ...s,
      board: s.board.map((b, i) => (cells!.includes(i) ? player : b)),
      left: s.left.map((l, i) => (i === player ? l.filter((x) => x !== a.piece) : l)),
      last: cells!,
    };
    let t = player;
    for (let k = 0; k < s.players; k++) {
      t = nextSeat(s, t);
      if (hasMove(next, t)) return { ok: true, state: { ...next, turn: t } };
    }
    return { ok: true, state: { ...next, over: true } };
  },
  getTurn: (s) => (s.over ? -1 : s.turn),
  getResult: (s) => (s.over ? rankResult(Array.from({ length: s.players }, (_x, p) => placed(s, p)), (i) => labelOf(s.names, i), "マス", "おいたマスの数") : null),
  // CPU：大きいブロックから。盤のまん中に近く、次につなげやすいところ
  cpuAction: (s, p, seed) => {
    const moves = movesOf(s, p);
    const size = (m: CornersAction) => PIECES[m.piece].length;
    const big = Math.max(...moves.map(size));
    return pickBest(moves.filter((m) => size(m) === big), (m) => {
      const cells = cellsOf(m.piece, m.orient, m.at)!;
      return -cells.reduce((a, i) => {
        const { r, c } = rcOf(G, i);
        return a + Math.abs(r - 3.5) + Math.abs(c - 3.5);
      }, 0);
    }, seededRandom(seed));
  },
});
