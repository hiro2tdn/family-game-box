import { DUO_HOWTO, duoBase, duoRules, other, levelSearch, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { gridOf } from "../../platform/kit/grid";

/**
 * ヘックス：ひし形の六角形のマスに、順番に石を置く。
 * 席0 は右上と左下、席1 は左上と右下の、自分の色の辺どうしを石でつないだら勝ち。引き分けはない（画面ではひし形を縦に置く）。
 * 入れかえルール：後の人は1手目のかわりに、先の人の最初の石を自分の石にできる（辺の向きに合わせて、斜めの線で折り返した場所へ）
 */
export const N = 7;
const NB: [number, number][] = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];

export interface HexState extends DuoBase {
  board: number[];
  turn: number;
  moves: number;
  last: number | null;
  winner: number | null;
  /** 勝ったときの、つないだ石 */
  path: number[];
  /** 後の人が入れかえたか */
  swapped: boolean;
}
export type HexAction = { type: "put"; at: number } | { type: "swap" };

const { rc } = gridOf(N);
export const neighbors = (i: number) => {
  const [r, c] = rc(i);
  return NB.filter(([dr, dc]) => r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N).map(([dr, dc]) => (r + dr) * N + c + dc);
};
/** 席の始まりの辺・終わりの辺か（席0：上→下、席1：左→右） */
const isStart = (seat: number, i: number) => (seat === 0 ? rc(i)[0] === 0 : rc(i)[1] === 0);
const isEnd = (seat: number, i: number) => (seat === 0 ? rc(i)[0] === N - 1 : rc(i)[1] === N - 1);

/**
 * 辺から辺まで、あといくつ石をおけばつながるか（自分の石は0、空きは1、相手の石は通れない）。
 * つながっていれば 0。つなげなければ Infinity
 */
export function distance(board: number[], seat: number): number {
  const dist = Array(N * N).fill(Infinity);
  const dq: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (!isStart(seat, i) || board[i] === other(seat)) continue;
    dist[i] = board[i] === seat ? 0 : 1;
    dq.push(i);
  }
  // 小さい順に（マスが少ないので、毎回一番小さいものを取り出す）
  const done = new Set<number>();
  while (dq.length) {
    let k = 0;
    for (let j = 1; j < dq.length; j++) if (dist[dq[j]] < dist[dq[k]]) k = j;
    const i = dq.splice(k, 1)[0];
    if (done.has(i)) continue;
    done.add(i);
    if (isEnd(seat, i)) return dist[i];
    for (const j of neighbors(i)) {
      if (board[j] === other(seat)) continue;
      const d = dist[i] + (board[j] === seat ? 0 : 1);
      if (d < dist[j]) {
        dist[j] = d;
        dq.push(j);
      }
    }
  }
  return Infinity;
}

/** つないだ石（なければ空） */
function pathOf(board: number[], seat: number): number[] {
  const seen = new Set<number>();
  const prev = new Map<number, number>();
  const stack = board.flatMap((p, i) => (p === seat && isStart(seat, i) ? [i] : []));
  stack.forEach((i) => seen.add(i));
  while (stack.length) {
    const i = stack.pop()!;
    if (isEnd(seat, i)) {
      const out = [i];
      let k = i;
      while (prev.has(k)) out.push((k = prev.get(k)!));
      return out;
    }
    for (const j of neighbors(i))
      if (board[j] === seat && !seen.has(j)) {
        seen.add(j);
        prev.set(j, i);
        stack.push(j);
      }
  }
  return [];
}

function play(s: HexState, a: HexAction, seat: number): HexState {
  if (a.type === "swap") {
    // 先の人の石を、斜めの線で折り返した場所に、後の人の石として置きなおす
    const first = s.last as number;
    const [r, c] = rc(first);
    const board = Array(N * N).fill(-1);
    const at = c * N + r;
    board[at] = seat;
    return { ...s, board, turn: other(seat), moves: s.moves + 1, last: at, swapped: true };
  }
  const board = [...s.board];
  board[a.at] = seat;
  const path = pathOf(board, seat);
  return { ...s, board, turn: other(seat), moves: s.moves + 1, last: a.at, winner: path.length ? seat : null, path };
}

/** 入れかえられるか（先の人が1つ目の石を置いた直後の、後の人の番だけ） */
export const canSwap = (s: HexState) => s.moves === 1 && s.winner === null;
export const movesOf = (s: HexState): HexAction[] => [
  ...(canSwap(s) ? [{ type: "swap" as const }] : []),
  ...s.board.flatMap((p, at) => (p < 0 ? [{ type: "put" as const, at }] : [])),
];

function evaluate(s: HexState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  return (distance(s.board, other(me)) - distance(s.board, me)) * 10;
}

export const rules = defineRules<HexState, HexAction, Record<string, never>>({
  id: "hex",
  name: "ヘックス",
  ...duoRules(),
  category: "line",
  description: "六角形のマスに石を置いて、自分の色の辺どうしをつなげる。相手の道をふさぎながら、先につないだ人の勝ち",
  howToPlay: [
    "1人は右上と左下の辺、もう1人は左上と右下の辺の担当です（盤のふちの線が自分の色の辺）。",
    "自分の番に、空いているマスに石を1つ置きます。隣あう六角形どうしがつながっています。",
    "自分の石をつなげて、担当の2つの辺の間に橋をかけたら勝ち。相手の道をふさぐのも大事です。必ずどちらかが勝ちます（引き分けはありません）。",
    "名前の横の「あと○」は、つながるまでに最低あと何個の石がいるかです。",
    "入れかえルール：先の人が最初の石を置いたら、後の人は石を置くかわりに「入れかえる」を選べます。その石が後の人の石になり（自分の辺の向きに合わせた場所へ動きます）、次は先の人の番です。だから先の人は、強すぎず弱すぎない場所に最初の石を置きます。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({ ...duoBase(names), board: Array(N * N).fill(-1), turn: 0, moves: 0, last: null, winner: null, path: [], swapped: false }),
  ...turnRules((s) => s.winner !== null, (s, a, player) => {
    if (a?.type === "swap") {
      if (!canSwap(s)) return { ok: false, reason: "入れかえられるのは、最初の石が置かれた直後だけです" };
      return { ok: true, state: play(s, { type: "swap" }, player) };
    }
    if (a?.type !== "put" || !Number.isInteger(a.at) || !(s.board[a.at] < 0)) return { ok: false, reason: "そこには置けません" };
    return { ok: true, state: play(s, { type: "put", at: a.at }, player) };
  }),
  getResult: (s) => (s.winner === null ? null : { winner: s.winner, reason: `${labelOf(s.names, s.winner)}が辺と辺をつないだ` }),
  cpuAction: (s, p, seed, level) =>
    levelSearch(s, p, level, seed, {
      moves: movesOf,
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: [1, 2, 3],
    }),
});
