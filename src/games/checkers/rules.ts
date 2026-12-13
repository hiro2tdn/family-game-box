import { DUO_HOWTO, duoBase, duoRules, other, levelSearch, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { gridOf } from "../../platform/kit/grid";

/**
 * チェッカー：8×8の黒いマスだけを使う。コマは斜め前に1マス進む。相手のコマをとびこえて取る（取れるときは必ず取る）。
 * 続けてとびこえられるときは、同じこまで続ける。一番奥まで行ったコマは「キング」になり、後ろにも1マス進める。
 * おたがい40手ずつ、取ることもキングでないコマを進めることもなかったら引き分け（40手ルール）
 */
export const N = 8;
/** この手数（2人合わせて）のあいだ、取ることもキングでないコマを動かすこともなかったら引き分け */
export const QUIET_MOVES = 80;

/** コマ：席と、キングか */
export type Piece = { seat: number; king: boolean } | null;
export interface CheckersState extends DuoBase {
  board: Piece[];
  turn: number;
  /** とびこえを続けているこま（なければ -1） */
  chain: number;
  moves: number;
  /** 最後に取るか、キングでないコマを動かしてからの手数 */
  quiet: number;
  last: { from: number; to: number; jumped: number | null } | null;
  winner: number | null;
}
export type CheckersAction = { type: "move"; from: number; to: number };

const { rc, at, inside } = gridOf(N);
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
    for (const dc of [-1, 1]) if (inside(r + dr, c + dc) && !s.board[at(r + dr, c + dc)]) list.push({ type: "move", from, to: at(r + dr, c + dc) });
  return list;
}

/** 取る手か（通った斜めの線の上にコマがある） */
export function isCapture(s: CheckersState, a: CheckersAction): boolean {
  const [fr, fc] = rc(a.from);
  const [tr, tc] = rc(a.to);
  const dr = Math.sign(tr - fr);
  const dc = Math.sign(tc - fc);
  for (let k = 1; fr + dr * k !== tr; k++) if (s.board[at(fr + dr * k, fc + dc * k)]) return true;
  return false;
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
  // とびこえたコマ：通った斜めの線の上の相手のコマ
  const dr = Math.sign(tr - fr);
  const dc = Math.sign(tc - fc);
  let jumped: number | null = null;
  for (let k = 1; fr + dr * k !== tr; k++) if (board[at(fr + dr * k, fc + dc * k)]) jumped = at(fr + dr * k, fc + dc * k);
  const jump = jumped !== null;
  if (jumped !== null) board[jumped] = null;
  board[a.from] = null;
  const crowned = !p.king && tr === (seat === 0 ? 0 : N - 1);
  board[a.to] = { seat, king: p.king || crowned };
  let next: CheckersState = { ...s, board, chain: -1, moves: s.moves + 1, quiet: jump || !p.king ? 0 : s.quiet + 1, last: { from: a.from, to: a.to, jumped } };
  // 続けてとびこえられるなら、番はそのまま（キングになったところで止まる）
  if (jump && !crowned && jumpsFrom(next, a.to).length > 0) return { ...next, chain: a.to };
  next = { ...next, turn: other(seat) };
  const foe = other(seat);
  let winner: number | null = null;
  if (movesOf(next, foe).length === 0) winner = seat;
  else if (next.quiet >= QUIET_MOVES) winner = -1;
  return { ...next, winner };
}

/** コマの点（キングは2点） */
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
  category: "classic",
  description: "斜めに進んで、相手のコマをとびこえて取る。相手のコマを全部取るか、動けなくした人の勝ち",
  howToPlay: [
    "コマは黒いマスだけを、斜め前に1マスずつ進みます。",
    "斜めの隣に相手のコマがいて、そのむこうが空いていたら、とびこえて取れます。取れるときは、必ず取ります。",
    "取ったあと、同じこまでまた取れるときは、続けてとびこえます。",
    "一番奥の列まで行ったコマは「キング」（★）になります。キングは斜め後ろにも1マス進めて、後ろ向きにも取れます。",
    `相手のコマを全部取るか、動けなくした人の勝ち。おたがい${QUIET_MOVES / 2}手ずつ、だれも取らず、キングでないコマも動かさなかったら引き分けです。`,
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
    quiet: 0,
    last: null,
    winner: null,
  }),
  ...turnRules((s) => s.winner !== null, (s, a, player) => {
    if (a?.type !== "move") return { ok: false, reason: "その操作はできません" };
    const ms = movesOf(s, player);
    if (!ms.some((m) => m.from === a.from && m.to === a.to)) {
      const mustJump = ms.length > 0 && isCapture(s, ms[0]);
      return { ok: false, reason: s.chain >= 0 ? "同じこまで続けて取ります" : mustJump ? "取れるコマがあるときは、取ります" : "そこには動けません" };
    }
    return { ok: true, state: play(s, { type: "move", from: a.from, to: a.to }, player) };
  }),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: `おたがい${QUIET_MOVES / 2}手、取り合いもキングでないコマの動きもなかった` }
        : { winner: s.winner, reason: countOf(s, other(s.winner)) === 0 ? `${labelOf(s.names, s.winner)}がコマを全部取った` : "相手が動けなくなった" },
  cpuAction: (s, p, seed, level) =>
    levelSearch(s, p, level, seed, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: [1, 4, 6],
    }),
});
