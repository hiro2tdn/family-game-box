/**
 * リバーシの CPU。先読み（src/platform/search.ts）で、読める範囲で一番よい手を選ぶ。
 * 速く読むために、CPU の中だけで使う軽い盤（64マスの数の配列）に置き換えて読む。ルールはエンジン（engine.ts）と同じ
 * （テストでエンジンと突き合わせている）。
 * 局面の点：角や辺を大事にするマスの価値と、置ける場所の多さ。終盤は最後まで読み切って石の差で選ぶ。
 * 同じくらいよい手が複数あるときは、シードの乱数で選ぶ（毎回同じ打ち方にならないように）。
 */
import { pick } from "../../platform/kit/cpu";
import { slips } from "../../platform/kit/duo";
import { seededRandom } from "../../platform/random";
import type { CpuLevel } from "../../platform/types";
import { bestMoves, WIN_SCORE, type SearchGame, type SearchLimits } from "../../platform/search";
import { SIZE } from "./engine";
import type { ReversiAction, ReversiState } from "./types";

/** 1手で読む局面の数の上限（スマホでも一瞬で終わる程度） */
const MAX_NODES = 40_000;

/** マスごとの価値：角は高く、角の隣は危ない */
const WEIGHTS = [
  100, -20, 10, 5, 5, 10, -20, 100,
  -20, -50, -2, -2, -2, -2, -50, -20,
  10, -2, 1, 1, 1, 1, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 1, 1, 1, 1, -2, 10,
  -20, -50, -2, -2, -2, -2, -50, -20,
  100, -20, 10, 5, 5, 10, -20, 100,
];
/** 角と、その隣の3マス（角が取られたら、隣はもう危なくない） */
const CORNER_NEIGHBORS: [number, number[]][] = [
  [0, [1, 8, 9]],
  [7, [6, 15, 14]],
  [56, [57, 48, 49]],
  [63, [62, 55, 54]],
];
const DIRS: [number, number][] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
/** 置く順：価値の高いマスから（角が先、角の隣は後） */
const ORDER = Array.from({ length: 64 }, (_, i) => i).sort((a, b) => WEIGHTS[b] - WEIGHTS[a]);

interface Pos {
  /** 0 は空き、1 は席0、2 は席1 */
  board: Int8Array;
  turn: number;
  /** 終わったか */
  over: boolean;
}

function flips(b: Int8Array, sq: number, me: number): number[] {
  if (b[sq] !== 0) return [];
  const mine = me + 1;
  const theirs = 2 - me;
  const r0 = sq >> 3;
  const c0 = sq & 7;
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr;
    let c = c0 + dc;
    let n = 0;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === theirs) {
      r += dr;
      c += dc;
      n++;
    }
    if (n > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === mine)
      for (let k = 1; k <= n; k++) out.push((r0 + dr * k) * 8 + (c0 + dc * k));
  }
  return out;
}

function canPlace(b: Int8Array, sq: number, me: number): boolean {
  if (b[sq] !== 0) return false;
  const mine = me + 1;
  const theirs = 2 - me;
  const r0 = sq >> 3;
  const c0 = sq & 7;
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr;
    let c = c0 + dc;
    let n = 0;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === theirs) {
      r += dr;
      c += dc;
      n++;
    }
    if (n > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === mine) return true;
  }
  return false;
}

function movesOf(b: Int8Array, me: number): number[] {
  const out: number[] = [];
  for (const sq of ORDER) if (canPlace(b, sq, me)) out.push(sq);
  return out;
}
function hasMove(b: Int8Array, me: number): boolean {
  for (let sq = 0; sq < 64; sq++) if (canPlace(b, sq, me)) return true;
  return false;
}
function mobility(b: Int8Array, me: number): number {
  let n = 0;
  for (let sq = 0; sq < 64; sq++) if (canPlace(b, sq, me)) n++;
  return n;
}

/** エンジンと同じ：置いて裏返し、次の人が置けなければパス、どちらも置けなければ終わり */
function play(p: Pos, sq: number): Pos {
  const board = p.board.slice();
  const me = p.turn;
  for (const f of flips(board, sq, me)) board[f] = me + 1;
  board[sq] = me + 1;
  const foe = 1 - me;
  if (hasMove(board, foe)) return { board, turn: foe, over: false };
  if (hasMove(board, me)) return { board, turn: me, over: false };
  return { board, turn: foe, over: true };
}

function count(b: Int8Array, me: number): number {
  let d = 0;
  for (let i = 0; i < 64; i++) if (b[i]) d += b[i] === me + 1 ? 1 : -1;
  return d;
}

function evaluate(p: Pos, me: number): number {
  const b = p.board;
  let score = 0;
  for (let i = 0; i < 64; i++) if (b[i]) score += b[i] === me + 1 ? WEIGHTS[i] : -WEIGHTS[i];
  for (const [corner, around] of CORNER_NEIGHBORS) {
    if (!b[corner]) continue;
    for (const i of around) if (b[i]) score -= b[i] === me + 1 ? WEIGHTS[i] : -WEIGHTS[i];
  }
  return score + 8 * (mobility(b, me) - mobility(b, 1 - me));
}

const reversiSearch: SearchGame<Pos, number> = {
  moves: (p) => movesOf(p.board, p.turn),
  play,
  turn: (p) => p.turn,
  terminal: (p, me) => {
    if (!p.over) return null;
    const d = count(p.board, me);
    return d > 0 ? WIN_SCORE + d * 100 : d < 0 ? -WIN_SCORE + d * 100 : 0;
  },
  evaluate,
  same: (a, b) => a === b,
};

function fromState(s: ReversiState): Pos {
  const board = new Int8Array(64);
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) board[r * 8 + c] = s.board[r][c] === null ? 0 : s.board[r][c]! + 1;
  return { board, turn: s.turn, over: !!s.result };
}

/** テスト用：CPU の中の盤で、置けるマスと置いたあとの局面（エンジンと同じになるか確かめる） */
export const internals = {
  moves: (s: ReversiState) => movesOf(fromState(s).board, s.turn).sort((a, b) => a - b),
  play: (s: ReversiState, sq: number) => {
    const p = play(fromState(s), sq);
    return { board: Array.from(p.board), turn: p.turn, over: p.over };
  },
  fromState,
};

/**
 * 強さごとの読み方（弱い・普通・強い）。弱いは1手先だけ見て、ときどき適当に指す（slips）。
 * 普通は少しだけ読む。強いは読める範囲で一番よい手
 */
const LIMITS: SearchLimits[] = [
  { maxNodes: MAX_NODES, maxDepth: 1 },
  { maxNodes: MAX_NODES / 10, maxDepth: 3 },
  { maxNodes: MAX_NODES, maxDepth: 64 },
];

export function cpuAction(state: ReversiState, player: number, seed: number, level: CpuLevel = 2): ReversiAction {
  const rand = seededRandom(seed);
  const root = fromState(state);
  const sq = slips(level, rand) ? pick(reversiSearch.moves(root), rand) : pick(bestMoves(reversiSearch, root, player, LIMITS[level]), rand);
  return { type: "place", to: [sq >> 3, sq & 7] };
}
