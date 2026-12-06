import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * スーパーまるばつ：9つの小さなまるばつが、大きなまるばつに並んでいる。
 * 小さなまるばつで3つ並べるとその場所を取れる。大きなまるばつで3つ並べた人の勝ち。
 * 打ったマスの場所が、次の人が打つ小さなまるばつになる
 */
export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export interface UltState extends DuoBase {
  /** cells[小さな盤][マス] = 席（なければ -1） */
  cells: number[][];
  /** 小さな盤ごとの勝ち（席、引き分けで閉じたら 2、まだなら -1） */
  boards: number[];
  /** 次に打つ小さな盤（どこでもよければ -1） */
  next: number;
  turn: number;
  moves: number;
  last: { board: number; cell: number } | null;
  winner: number | null;
}
export type UltAction = { type: "put"; board: number; cell: number };

const lineWinner = (v: number[]) => {
  for (const l of LINES) if (v[l[0]] >= 0 && v[l[0]] < 2 && l.every((i) => v[i] === v[l[0]])) return v[l[0]];
  return -1;
};
export const bigLine = (s: UltState) => LINES.find((l) => s.boards[l[0]] >= 0 && s.boards[l[0]] < 2 && l.every((i) => s.boards[i] === s.boards[l[0]])) ?? null;

export const FIRST_BAN = 4;
export function movesOf(s: UltState): UltAction[] {
  const list: UltAction[] = [];
  // 一番最初の1手は、真ん中の小さな盤には打てない（先の人が有利になりすぎないように）
  const bs = s.next >= 0 ? [s.next] : s.boards.flatMap((b, i) => (b < 0 && (s.moves > 0 || i !== FIRST_BAN) ? [i] : []));
  for (const board of bs) s.cells[board].forEach((p, cell) => p < 0 && list.push({ type: "put", board, cell }));
  return list;
}

function play(s: UltState, a: UltAction, seat: number): UltState {
  const cells = s.cells.map((c, i) => (i === a.board ? c.map((x, k) => (k === a.cell ? seat : x)) : c));
  const boards = [...s.boards];
  const w = lineWinner(cells[a.board]);
  if (w >= 0) boards[a.board] = w;
  else if (cells[a.board].every((x) => x >= 0)) boards[a.board] = 2;
  const next = boards[a.cell] < 0 ? a.cell : -1;
  const st: UltState = { ...s, cells, boards, next, turn: other(seat), moves: s.moves + 1, last: { board: a.board, cell: a.cell } };
  let winner: number | null = null;
  if (bigLine(st)) winner = seat;
  else if (boards.every((b) => b >= 0)) {
    const d = boards.filter((b) => b === 0).length - boards.filter((b) => b === 1).length;
    winner = d === 0 ? -1 : d > 0 ? 0 : 1;
  }
  return { ...st, winner };
}

function lineScore(v: number[], me: number): number {
  let n = 0;
  for (const l of LINES) {
    const mine = l.filter((i) => v[i] === me).length;
    const theirs = l.filter((i) => v[i] === other(me)).length;
    const blocked = l.some((i) => v[i] === 2);
    if (blocked) continue;
    if (theirs === 0) n += mine * mine;
    if (mine === 0) n -= theirs * theirs;
  }
  return n;
}

function evaluate(s: UltState, me: number): number {
  if (s.winner === me) return 100000 - s.moves;
  if (s.winner === other(me)) return -100000 + s.moves;
  if (s.winner === -1) return 0;
  let v = lineScore(s.boards, me) * 60;
  s.cells.forEach((c, b) => {
    if (s.boards[b] < 0) v += lineScore(c, me) * (b === 4 ? 3 : 2);
  });
  // 相手をどこでも打てるようにしてしまうのはよくない
  if (s.next < 0) v += s.turn === me ? 15 : -15;
  return v;
}

export const rules = defineRules<UltState, UltAction, Record<string, never>>({
  id: "ultimate",
  name: "スーパーまるばつ",
  ...duoRules(),
  description: "まるばつの中にまるばつ！ 打った場所で、相手が次に打つところが決まる。大きなまるばつで3つ並べた人の勝ち",
  howToPlay: [
    "大きな盤の9マスそれぞれに、小さなまるばつがあります。",
    "小さなまるばつで3つ並べると、そのマスは自分のものになります。",
    "打ったマスが小さな盤のどこか（たとえば右上）だと、次の人は大きな盤の同じ場所（右上）の小さなまるばつに打ちます。そこがもう決まっていたら、どこに打ってもかまいません。",
    "大きな盤で3つ並べた人の勝ち。全部決まってもならばなければ、取ったマスの多い人の勝ちです。",
    "先の人が有利になりすぎないように、一番最初の1手は、真ん中の小さなまるばつには打てません。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    cells: Array.from({ length: 9 }, () => Array(9).fill(-1)),
    boards: Array(9).fill(-1),
    next: -1,
    turn: 0,
    moves: 0,
    last: null,
    winner: null,
  }),
  ...turnRules((s) => s.winner !== null, (s, a, player) => {
    if (a?.type !== "put" || !movesOf(s).some((m) => m.board === a.board && m.cell === a.cell))
      return { ok: false, reason: s.next >= 0 ? "光っている小さなまるばつに打ってね" : "そこには打てません" };
    return { ok: true, state: play(s, { type: "put", board: a.board, cell: a.cell }, player) };
  }),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: "取ったマスの数が同じ" }
        : { winner: s.winner, reason: bigLine(s) ? `${labelOf(s.names, s.winner)}が大きな盤で3つ並べた` : "取ったマスが多い" },
  cpuAction: (s, p, seed) =>
    searchBest(s, p, {
      moves: movesOf,
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: s.next < 0 ? 2 : 3,
      rand: seededRandom(seed),
    }),
});
