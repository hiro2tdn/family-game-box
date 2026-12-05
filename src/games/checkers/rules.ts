import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * チェッカー：8×8の黒いマスだけを使う。こまはななめ前に1マス進む。相手のこまをとびこえて取る（取れるときは必ず取る）。
 * 続けてとびこえられるときは、同じこまで続ける。いちばん奥まで行ったこまは「キング」になり、うしろにも進める
 */
export const N = 8;
export const MAX_MOVES = 160;

/** こま：席と、キングか */
export type Piece = { seat: number; king: boolean } | null;
export interface CheckersState extends DuoBase {
  board: Piece[];
  turn: number;
  /** とびこえを続けているこま（なければ -1） */
  chain: number;
  moves: number;
  last: { from: number; to: number; jumped: number | null } | null;
  winner: number | null;
}
export type CheckersAction = { type: "move"; from: number; to: number };

const rc = (i: number) => [Math.floor(i / N), i % N] as const;
const at = (r: number, c: number) => r * N + c;
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;
/** 席0 は下から上へ、席1 は上から下へ進む */
const forward = (seat: number) => (seat === 0 ? -1 : 1);

function dirsOf(p: NonNullable<Piece>): number[] {
  return p.king ? [-1, 1] : [forward(p.seat)];
}

function jumpsFrom(s: CheckersState, from: number): CheckersAction[] {
  const p = s.board[from];
  if (!p) return [];
  const [r, c] = rc(from);
  const list: CheckersAction[] = [];
  for (const dr of dirsOf(p))
    for (const dc of [-1, 1]) {
      const mr = r + dr;
      const mc = c + dc;
      const tr = r + dr * 2;
      const tc = c + dc * 2;
      if (!inside(tr, tc)) continue;
      const mid = s.board[at(mr, mc)];
      if (mid && mid.seat !== p.seat && !s.board[at(tr, tc)]) list.push({ type: "move", from, to: at(tr, tc) });
    }
  return list;
}

function stepsFrom(s: CheckersState, from: number): CheckersAction[] {
  const p = s.board[from];
  if (!p) return [];
  const [r, c] = rc(from);
  const list: CheckersAction[] = [];
  for (const dr of dirsOf(p))
    for (const dc of [-1, 1]) {
      const tr = r + dr;
      const tc = c + dc;
      if (inside(tr, tc) && !s.board[at(tr, tc)]) list.push({ type: "move", from, to: at(tr, tc) });
    }
  return list;
}

/** 今の番の人が打てる手（取れるときは取る手だけ） */
export function movesOf(s: CheckersState, seat: number): CheckersAction[] {
  if (s.chain >= 0) return jumpsFrom(s, s.chain);
  const mine = s.board.flatMap((p, i) => (p?.seat === seat ? [i] : []));
  const jumps = mine.flatMap((i) => jumpsFrom(s, i));
  return jumps.length ? jumps : mine.flatMap((i) => stepsFrom(s, i));
}

function play(s: CheckersState, a: CheckersAction, seat: number): CheckersState {
  const board = [...s.board];
  const p = board[a.from]!;
  const [fr, fc] = rc(a.from);
  const [tr, tc] = rc(a.to);
  const jump = Math.abs(tr - fr) === 2;
  const jumped = jump ? at((fr + tr) / 2, (fc + tc) / 2) : null;
  if (jumped !== null) board[jumped] = null;
  board[a.from] = null;
  const crowned = !p.king && tr === (seat === 0 ? 0 : N - 1);
  board[a.to] = { seat, king: p.king || crowned };
  let next: CheckersState = { ...s, board, chain: -1, moves: s.moves + 1, last: { from: a.from, to: a.to, jumped } };
  // 続けてとびこえられるなら、番はそのまま（キングになったところで止まる）
  if (jump && !crowned && jumpsFrom(next, a.to).length > 0) return { ...next, chain: a.to };
  next = { ...next, turn: other(seat) };
  const foe = other(seat);
  let winner: number | null = null;
  if (movesOf(next, foe).length === 0) winner = seat;
  else if (next.moves >= MAX_MOVES) {
    const v = score(next, 0) - score(next, 1);
    winner = v === 0 ? -1 : v > 0 ? 0 : 1;
  }
  return { ...next, winner };
}

/** こまの点（キングは2点） */
const score = (s: CheckersState, seat: number) => s.board.reduce((n, p) => n + (p?.seat === seat ? (p.king ? 2 : 1) : 0), 0);
export const countOf = (s: CheckersState, seat: number) => s.board.filter((p) => p?.seat === seat).length;

function evaluate(s: CheckersState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  if (s.winner === -1) return 0;
  let v = (score(s, me) - score(s, other(me))) * 100;
  // 前に進んだこまは少しよい
  s.board.forEach((p, i) => {
    if (!p || p.king) return;
    const r = Math.floor(i / N);
    const adv = p.seat === 0 ? N - 1 - r : r;
    v += (p.seat === me ? 1 : -1) * adv * 3;
  });
  return v;
}

export const rules = defineRules<CheckersState, CheckersAction, Record<string, never>>({
  id: "checkers",
  name: "チェッカー",
  ...duoRules(),
  description: "ななめに進んで、相手のこまをとびこえて取る。相手のこまをぜんぶ取るか、動けなくした人の勝ち（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    "こまは黒いマスだけを、ななめ前に1マスずつ進みます。",
    "ななめのとなりに相手のこまがいて、そのむこうが空いていたら、とびこえて取れます。取れるときは、必ず取ります。",
    "取ったあと、同じこまでまた取れるときは、続けてとびこえます。",
    "いちばん奥の列まで行ったこまは「キング」（★）になり、うしろにも進めます。",
    `相手のこまをぜんぶ取るか、動けなくした人の勝ち。${MAX_MOVES}手で決まらなければ、のこったこま（キングは2こ分）の多い人の勝ちです。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    board: Array.from({ length: N * N }, (_, i) => {
      const [r, c] = rc(i);
      if ((r + c) % 2 === 0) return null;
      return r <= 2 ? { seat: 1, king: false } : r >= N - 3 ? { seat: 0, king: false } : null;
    }),
    turn: 0,
    chain: -1,
    moves: 0,
    last: null,
    winner: null,
  }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "move") return { ok: false, reason: "その操作はできません" };
    const ms = movesOf(s, player);
    if (!ms.some((m) => m.from === a.from && m.to === a.to)) {
      const mustJump = ms.length > 0 && Math.abs(Math.floor(ms[0].to / N) - Math.floor(ms[0].from / N)) === 2;
      return { ok: false, reason: s.chain >= 0 ? "同じこまで続けて取ります" : mustJump ? "取れるこまがあるときは、取ります" : "そこには動けません" };
    }
    return { ok: true, state: play(s, { type: "move", from: a.from, to: a.to }, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: `${MAX_MOVES}手で、こまの数が同じ` }
        : { winner: s.winner, reason: s.moves >= MAX_MOVES ? "のこったこまが多い" : countOf(s, other(s.winner)) === 0 ? `${labelOf(s.names, s.winner)}がこまをぜんぶ取った` : "相手が動けなくなった" },
  cpuAction: (s, p, seed) =>
    searchBest(s, p, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: 4,
      rand: seededRandom(seed),
    }),
});
