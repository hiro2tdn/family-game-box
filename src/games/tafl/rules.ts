import { DUO_HOWTO, duoBase, duoRules, levelSearch, other, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { gridOf } from "../../platform/kit/grid";

/**
 * ブランダブ（アイルランドの昔の盤ゲーム。タフルの仲間）：7×7の盤。
 * 席0（せめる側・8個）が先に動く。席1（守る側）は王様1個と守り4個。
 * コマはみんな縦・横にいくつでも進める（とびこえはなし）。真ん中（王座）と四隅には王様しか止まれない（空いた王座は通りぬけられる）。
 * 相手のコマを縦か横に自分のコマ2つではさむと取れる（四隅と、空いた王座も、はさむ側として使える）。
 * 王様は、王座かその隣にいるときは4方向をかこまれると、それ以外の場所では、せめる側の2つではさまれると取られる。
 * 王様が四隅のどれかに着いたら守る側の勝ち。王様を取ったらせめる側の勝ち。動けなくなった人の負け
 */
export const N = 7;
export const MAX_MOVES = 150;
export const ATTACK = 0;
export const DEFEND = 1;
/** マスのコマ：-1 空き / 0 せめる側 / 1 守る側 / 2 王様（守る側） */
export const KING = 2;
export const EMPTY = -1;

export interface TaflState extends DuoBase {
  board: number[];
  turn: number;
  moves: number;
  last: { from: number; to: number; caught: number[] } | null;
  /** 勝った席（-1 は引き分け。まだなら null） */
  winner: number | null;
  /** 勝った理由（画面と結果に出す） */
  why: "corner" | "king" | "stuck" | "limit" | null;
}
export type TaflAction = { type: "move"; from: number; to: number };

const { rc, at, inside } = gridOf(N);
export const THRONE = at(3, 3);
export const CORNERS = [at(0, 0), at(0, N - 1), at(N - 1, 0), at(N - 1, N - 1)];
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
export const sideOf = (p: number) => (p === EMPTY ? -1 : p === KING ? DEFEND : p);
const special = (i: number) => i === THRONE || CORNERS.includes(i);

export function initialBoard(): number[] {
  const b = Array(N * N).fill(EMPTY);
  for (const [r, c] of [[0, 3], [1, 3], [5, 3], [6, 3], [3, 0], [3, 1], [3, 5], [3, 6]]) b[at(r, c)] = ATTACK;
  for (const [r, c] of [[2, 3], [4, 3], [3, 2], [3, 4]]) b[at(r, c)] = DEFEND;
  b[THRONE] = KING;
  return b;
}

/** そのコマの行けるマス */
export function stepsFrom(s: TaflState, from: number): number[] {
  const p = s.board[from];
  if (p === EMPTY) return [];
  const [r, c] = rc(from);
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    for (let k = 1; ; k++) {
      const rr = r + dr * k;
      const cc = c + dc * k;
      if (!inside(rr, cc)) break;
      const i = at(rr, cc);
      if (s.board[i] !== EMPTY) break;
      // 王座と四隅に止まれるのは王様だけ（空いた王座は通りぬけてよい）
      if (special(i) && p !== KING) continue;
      out.push(i);
    }
  }
  return out;
}

export function movesOf(s: TaflState, seat: number): TaflAction[] {
  const list: TaflAction[] = [];
  s.board.forEach((p, from) => {
    if (sideOf(p) === seat) for (const to of stepsFrom(s, from)) list.push({ type: "move", from, to });
  });
  return list;
}

/** マス i が、席 seat のコマをはさむ側として働くか（自分のコマ・四隅・空いた王座。王様のいる王座は、せめる側のコマをはさめる） */
function hostileTo(board: number[], i: number, victimSide: number): boolean {
  const p = board[i];
  if (p !== EMPTY) return sideOf(p) !== victimSide;
  if (CORNERS.includes(i)) return true;
  if (i === THRONE) return true;
  return false;
}
function kingSurrounded(board: number[], k: number): boolean {
  const [r, c] = rc(k);
  return DIRS.every(([dr, dc]) => {
    const rr = r + dr;
    const cc = c + dc;
    if (!inside(rr, cc)) return false;
    const i = at(rr, cc);
    return board[i] === ATTACK || (i === THRONE && board[i] === EMPTY);
  });
}
const nearThrone = (i: number) => i === THRONE || DIRS.some(([dr, dc]) => at(3 + dr, 3 + dc) === i);

/** to に動いたあとに取れるコマ */
function caughtBy(board: number[], to: number, seat: number): number[] {
  const [r, c] = rc(to);
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const r1 = r + dr;
    const c1 = c + dc;
    const r2 = r + dr * 2;
    const c2 = c + dc * 2;
    if (!inside(r1, c1)) continue;
    const v = at(r1, c1);
    const p = board[v];
    if (p === EMPTY || sideOf(p) === seat) continue;
    if (p === KING) {
      // 王様：王座かその隣なら4方向、ほかは2つではさむ
      if (nearThrone(v)) {
        if (kingSurrounded(board, v)) out.push(v);
      } else if (inside(r2, c2) && (board[at(r2, c2)] === ATTACK || CORNERS.includes(at(r2, c2)))) out.push(v);
      continue;
    }
    if (inside(r2, c2) && hostileTo(board, at(r2, c2), sideOf(p))) out.push(v);
  }
  return out;
}

export const kingAt = (s: Pick<TaflState, "board">) => s.board.indexOf(KING);

function play(s: TaflState, a: TaflAction, seat: number): TaflState {
  const board = [...s.board];
  board[a.to] = board[a.from];
  board[a.from] = EMPTY;
  const caught = caughtBy(board, a.to, seat);
  for (const i of caught) board[i] = EMPTY;
  const next: TaflState = { ...s, board, turn: other(seat), moves: s.moves + 1, last: { from: a.from, to: a.to, caught }, winner: null, why: null };
  if (CORNERS.includes(board.indexOf(KING))) return { ...next, winner: DEFEND, why: "corner" };
  if (board.indexOf(KING) < 0) return { ...next, winner: ATTACK, why: "king" };
  if (movesOf(next, other(seat)).length === 0) return { ...next, winner: seat, why: "stuck" };
  if (next.moves >= MAX_MOVES) return { ...next, winner: -1, why: "limit" };
  return next;
}

/** 王様から、とちゅうに何もなく着ける隅の数 */
function openCorners(board: number[], k: number): number {
  const [r, c] = rc(k);
  let n = 0;
  for (const [dr, dc] of DIRS) {
    for (let d = 1; ; d++) {
      const rr = r + dr * d;
      const cc = c + dc * d;
      if (!inside(rr, cc) || (board[at(rr, cc)] !== EMPTY && !CORNERS.includes(at(rr, cc)))) break;
      if (CORNERS.includes(at(rr, cc))) {
        n++;
        break;
      }
    }
  }
  return n;
}

/** せめる側から見た点 */
function attackScore(s: TaflState): number {
  const k = kingAt(s);
  const [kr, kc] = rc(k);
  let v = 0;
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i] === ATTACK) v += 10;
    else if (s.board[i] === DEFEND) v -= 14;
  }
  v -= openCorners(s.board, k) * 60;
  // 王様が次に動いた先から、隅へまっすぐ行ける道（2手で逃げられるおそれ）
  const board = s.board;
  for (const to of stepsFrom(s as TaflState, k)) {
    const b = [...board];
    b[to] = KING;
    b[k] = EMPTY;
    const open = openCorners(b, to);
    v -= open >= 2 ? 40 : open * 12;
  }
  // 王様の隣のせめる側
  for (const [dr, dc] of DIRS) if (inside(kr + dr, kc + dc) && s.board[at(kr + dr, kc + dc)] === ATTACK) v += 8;
  // 王様が隅に近いほど守る側に有利
  const toCorner = Math.min(...CORNERS.map((q) => Math.abs(rc(q)[0] - kr) + Math.abs(rc(q)[1] - kc)));
  v += toCorner * 4;
  // 隅の斜め隣（隅への入り口）を、せめる側がふさいでいるとよい
  for (const [r, c] of [[1, 1], [1, 5], [5, 1], [5, 5]]) if (s.board[at(r, c)] === ATTACK) v += 3;
  return v;
}
function evaluate(s: TaflState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  if (s.winner === -1) return 0;
  const a = attackScore(s);
  return me === ATTACK ? a : -a;
}

export const rules = defineRules<TaflState, TaflAction, Record<string, never>>({
  id: "tafl",
  name: "ブランダブ",
  ...duoRules(),
  category: "board",
  playerNames: ["せめる側", "守る側"],
  description: "アイルランドの昔の盤ゲーム。守る側は王様を盤の隅へ逃がし、せめる側は王様をかこんで取る",
  howToPlay: [
    "7×7の盤。せめる側（8個）と、守る側（王様1個と守り4個）に分かれます。せめる側が先に動きます。",
    "コマはどれも、縦か横にまっすぐ何マスでも進めます。ほかのコマはとびこえられません。",
    "真ん中の王座と四隅には、王様しか止まれません（空いた王座は通りぬけられます）。",
    "相手のコマを、縦か横に自分のコマ2つではさむと取れます。四隅と空いた王座も、はさむ側として使えます。自分から間に入ったときは取られません。",
    "王様は、王座かその隣にいるときは4方向をかこまれると取られます。それ以外の場所では、せめる側の2つではさまれると取られます。",
    `王様が四隅のどれかに着いたら守る側の勝ち。王様を取ったらせめる側の勝ち。動けなくなった人の負け。${MAX_MOVES}手で決まらなければ引き分けです。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    board: initialBoard(),
    turn: ATTACK,
    moves: 0,
    last: null,
    winner: null,
    why: null,
  }),
  ...turnRules((s) => s.winner !== null, (s, a, player) => {
    if (a?.type !== "move" || sideOf(s.board[a.from] ?? EMPTY) !== player || !stepsFrom(s, a.from).includes(a.to)) return { ok: false, reason: "そこには動けません" };
    return { ok: true, state: play(s, a, player) };
  }),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: `${MAX_MOVES}手で決まらなかった` }
        : {
            winner: s.winner,
            reason:
              s.why === "corner"
                ? `${labelOf(s.names, DEFEND)}の王様が隅に着いた`
                : s.why === "king"
                  ? `${labelOf(s.names, ATTACK)}が王様を取った`
                  : "相手が動けなくなった",
          },
  cpuAction: (s, p, seed, level) =>
    levelSearch(s, p, level, seed, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: [1, 2, 3],
    }),
});
