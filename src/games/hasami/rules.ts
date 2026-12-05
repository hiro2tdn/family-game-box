import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * はさみしょうぎ：9×9の盤。こまはたて・よこにいくつでも進める（とびこえはなし）。
 * 相手のこまを、たて・よこにはさむと取れる（すみのこまは、2方向をふさげば取れる）。先に5こ取った人の勝ち
 */
export const N = 9;
export const GOAL = 5;
export const MAX_MOVES = 200;

export interface HasamiState extends DuoBase {
  /** マスごとのこま（席。なければ -1）。席0 は下の段、席1 は上の段から始まる */
  board: number[];
  taken: number[];
  turn: number;
  moves: number;
  last: { from: number; to: number; caught: number[] } | null;
  winner: number | null;
}
export type HasamiAction = { type: "move"; from: number; to: number };

const rc = (i: number) => [Math.floor(i / N), i % N] as const;
const at = (r: number, c: number) => r * N + c;
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** そのこまの行けるマス */
export function stepsFrom(s: HasamiState, from: number): number[] {
  const [r, c] = rc(from);
  const list: number[] = [];
  for (const [dr, dc] of DIRS) {
    for (let k = 1; ; k++) {
      const rr = r + dr * k;
      const cc = c + dc * k;
      if (!inside(rr, cc) || s.board[at(rr, cc)] >= 0) break;
      list.push(at(rr, cc));
    }
  }
  return list;
}

/** 動けるこまがあるか */
function canMove(s: HasamiState, seat: number): boolean {
  return s.board.some((p, i) => p === seat && stepsFrom(s, i).length > 0);
}

export function movesOf(s: HasamiState, seat: number): HasamiAction[] {
  const list: HasamiAction[] = [];
  s.board.forEach((p, from) => {
    if (p === seat) for (const to of stepsFrom(s, from)) list.push({ type: "move", from, to });
  });
  return list;
}

/** to に動いたあとに取れるこま */
function caughtBy(board: number[], to: number, seat: number): number[] {
  const foe = other(seat);
  const [r, c] = rc(to);
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const run: number[] = [];
    for (let k = 1; ; k++) {
      const rr = r + dr * k;
      const cc = c + dc * k;
      if (!inside(rr, cc)) break;
      const p = board[at(rr, cc)];
      if (p === foe) run.push(at(rr, cc));
      else {
        if (p === seat && run.length) out.push(...run);
        break;
      }
    }
  }
  // すみ：すみの相手のこまの、となり2つを自分のこまでふさいだら取れる
  for (const [cr, cc, a, b] of [
    [0, 0, at(0, 1), at(1, 0)],
    [0, N - 1, at(0, N - 2), at(1, N - 1)],
    [N - 1, 0, at(N - 2, 0), at(N - 1, 1)],
    [N - 1, N - 1, at(N - 2, N - 1), at(N - 1, N - 2)],
  ]) {
    const corner = at(cr, cc);
    if (board[corner] === foe && (to === a || to === b) && board[a] === seat && board[b] === seat) out.push(corner);
  }
  return [...new Set(out)];
}

function play(s: HasamiState, a: HasamiAction, seat: number): HasamiState {
  const board = [...s.board];
  board[a.to] = seat;
  board[a.from] = -1;
  const caught = caughtBy(board, a.to, seat);
  for (const i of caught) board[i] = -1;
  const taken = s.taken.map((t, i) => (i === seat ? t + caught.length : t));
  const next: HasamiState = { ...s, board, taken, turn: other(seat), moves: s.moves + 1, last: { from: a.from, to: a.to, caught } };
  let winner: number | null = null;
  if (taken[seat] >= GOAL) winner = seat;
  else if (!canMove(next, other(seat))) winner = seat;
  else if (next.moves >= MAX_MOVES) winner = taken[0] === taken[1] ? -1 : taken[0] > taken[1] ? 0 : 1;
  return { ...next, winner };
}

function evaluate(s: HasamiState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  if (s.winner === -1) return 0;
  return (s.taken[me] - s.taken[other(me)]) * 100;
}

export const rules = defineRules<HasamiState, HasamiAction, Record<string, never>>({
  id: "hasami",
  name: "はさみしょうぎ",
  ...duoRules(),
  description: "こまをたて・よこに動かして、相手のこまをはさんで取る。先に5こ取った人の勝ち（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    "自分のこまは手前の1列に9こ。自分の番に、こまを1つ、たてかよこにまっすぐ動かします。何マスでも進めますが、ほかのこまはとびこえられません。",
    "相手のこまを、自分のこまでたてかよこにはさむと取れます。ならんだ何こでも、まとめてはさめます。",
    "すみにいる相手のこまは、となりの2マスを自分のこまでふさぐと取れます。",
    "自分から相手のこまのあいだに入ったときは、取られません。",
    `先に相手のこまを${GOAL}こ取った人の勝ち。${MAX_MOVES}手で決まらなければ、取った数の多い人の勝ちです。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    board: Array.from({ length: N * N }, (_, i) => (i >= N * (N - 1) ? 0 : i < N ? 1 : -1)),
    taken: [0, 0],
    turn: 0,
    moves: 0,
    last: null,
    winner: null,
  }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "move" || s.board[a.from] !== player || !stepsFrom(s, a.from).includes(a.to)) return { ok: false, reason: "そこには動けません" };
    return { ok: true, state: play(s, a, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: `${MAX_MOVES}手で、取った数が同じ` }
        : {
            winner: s.winner,
            reason: s.taken[s.winner] >= GOAL ? `${labelOf(s.names, s.winner)}が${GOAL}こ取った` : s.moves >= MAX_MOVES ? "取った数が多い" : "相手が動けなくなった",
          },
  cpuAction: (s, p, seed) =>
    searchBest(s, p, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: 2,
      rand: seededRandom(seed),
    }),
});
