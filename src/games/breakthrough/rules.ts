import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * とっぱレース（ブレイクスルー）：7×7の盤。こまは前か、ななめ前に1マス進む。ななめ前の相手のこまは取れる。
 * 1つでも相手のいちばん奥の列にたどり着いた人の勝ち
 */
export const N = 7;

export interface BreakState extends DuoBase {
  /** マスごとのこま（席。なければ -1）。席0 は下から上へ、席1 は上から下へ進む */
  board: number[];
  turn: number;
  moves: number;
  last: { from: number; to: number; took: boolean } | null;
  winner: number | null;
}
export type BreakAction = { type: "move"; from: number; to: number };

const fwd = (seat: number) => (seat === 0 ? -1 : 1);
const goalRow = (seat: number) => (seat === 0 ? 0 : N - 1);

export function stepsFrom(s: BreakState, from: number): number[] {
  const seat = s.board[from];
  if (seat < 0) return [];
  const r = Math.floor(from / N);
  const c = from % N;
  const rr = r + fwd(seat);
  if (rr < 0 || rr >= N) return [];
  const out: number[] = [];
  for (const dc of [-1, 0, 1]) {
    const cc = c + dc;
    if (cc < 0 || cc >= N) continue;
    const t = s.board[rr * N + cc];
    if (t < 0 || (dc !== 0 && t === other(seat))) out.push(rr * N + cc);
  }
  return out;
}

export function movesOf(s: BreakState, seat: number): BreakAction[] {
  const list: BreakAction[] = [];
  s.board.forEach((p, from) => {
    if (p === seat) for (const to of stepsFrom(s, from)) list.push({ type: "move", from, to });
  });
  return list;
}

export const countOf = (s: BreakState, seat: number) => s.board.filter((p) => p === seat).length;

function play(s: BreakState, a: BreakAction, seat: number): BreakState {
  const board = [...s.board];
  const took = board[a.to] === other(seat);
  board[a.to] = seat;
  board[a.from] = -1;
  const next: BreakState = { ...s, board, turn: other(seat), moves: s.moves + 1, last: { from: a.from, to: a.to, took } };
  const win = Math.floor(a.to / N) === goalRow(seat) || !board.includes(other(seat)) || movesOf(next, other(seat)).length === 0;
  return { ...next, winner: win ? seat : null };
}

function evaluate(s: BreakState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  let v = 0;
  s.board.forEach((p, i) => {
    if (p < 0) return;
    const r = Math.floor(i / N);
    const adv = p === 0 ? N - 1 - r : r;
    // こまの数と、進みぐあい（奥ほど大きく）
    v += (p === me ? 1 : -1) * (100 + adv * adv * 4);
  });
  return v;
}

export const rules = defineRules<BreakState, BreakAction, Record<string, never>>({
  id: "breakthrough",
  name: "とっぱレース",
  ...duoRules(),
  description: "こまを前に進めて、相手の陣地のいちばん奥をめざす。ななめ前の相手は取れる。先にとっぱした人の勝ち（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    "自分のこまは手前の2列。自分の番に、こまを1つ、前かななめ前に1マス進めます。",
    "ななめ前に相手のこまがいたら、取って進めます（まっすぐ前のこまは取れません）。",
    "1つでも相手のいちばん奥の列にたどり着いたら勝ち。相手のこまをぜんぶ取っても勝ちです。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    board: Array.from({ length: N * N }, (_, i) => (i < N * 2 ? 1 : i >= N * (N - 2) ? 0 : -1)),
    turn: 0,
    moves: 0,
    last: null,
    winner: null,
  }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "move" || s.board[a.from] !== player || !stepsFrom(s, a.from).includes(a.to)) return { ok: false, reason: "そこには進めません" };
    return { ok: true, state: play(s, { type: "move", from: a.from, to: a.to }, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : { winner: s.winner, reason: countOf(s, other(s.winner)) === 0 ? `${labelOf(s.names, s.winner)}が相手のこまをぜんぶ取った` : `${labelOf(s.names, s.winner)}がとっぱした！` },
  cpuAction: (s, p, seed) =>
    searchBest(s, p, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: 3,
      rand: seededRandom(seed),
    }),
});
