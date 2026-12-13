import { DUO_HOWTO, duoBase, duoRules, other, slips, type DuoBase } from "../../platform/kit/duo";
import { pick } from "../../platform/kit/cpu";
import { labelOf } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/** 五目並べ：15×15 の盤に順番に石を置き、縦・横・ななめに5つ（以上）並べたら勝ち */
export const N = 15;
const DIRS: [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]];

export interface GomokuState extends DuoBase {
  /** -1 は空き */
  board: number[];
  turn: number;
  moves: number;
  last: number | null;
  winner: number | null;
  /** 勝った並び */
  line: number[];
  over: boolean;
}
export type GomokuAction = { type: "put"; at: number };

const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;

/** at を通る、dir 向きの seat の石の並び（at を含む） */
function runOf(board: readonly number[], at: number, seat: number, [dr, dc]: [number, number]) {
  const r = Math.floor(at / N);
  const c = at % N;
  const cells = [at];
  let open = 0;
  for (const s of [1, -1]) {
    let k = 1;
    while (inside(r + dr * k * s, c + dc * k * s) && board[(r + dr * k * s) * N + c + dc * k * s] === seat) {
      cells.push((r + dr * k * s) * N + c + dc * k * s);
      k++;
    }
    if (inside(r + dr * k * s, c + dc * k * s) && board[(r + dr * k * s) * N + c + dc * k * s] === -1) open++;
  }
  return { cells, open };
}

/** at に seat の石を置いたら5つ並ぶか（並んだ石。なければ空） */
export function fiveAt(board: readonly number[], at: number, seat: number): number[] {
  for (const d of DIRS) {
    const { cells } = runOf(board, at, seat, d);
    if (cells.length >= 5) return cells;
  }
  return [];
}

/** そこに置いたときの並びの価値（CPU 用） */
function valueAt(board: readonly number[], at: number, seat: number): number {
  let v = 0;
  for (const d of DIRS) {
    const { cells, open } = runOf(board, at, seat, d);
    const n = cells.length;
    if (n >= 5) v += 1e7;
    else if (open === 0) continue;
    else if (n === 4) v += open === 2 ? 1e5 : 1e4;
    else if (n === 3) v += open === 2 ? 5e3 : 400;
    else if (n === 2) v += open === 2 ? 150 : 30;
    else v += open * 4;
  }
  return v;
}

/** 石の近く（2マス以内）の空き。盤が空なら真ん中 */
export function candidates(board: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (board[i] !== -1) continue;
    const r = Math.floor(i / N);
    const c = i % N;
    let near = false;
    for (let dr = -2; dr <= 2 && !near; dr++)
      for (let dc = -2; dc <= 2 && !near; dc++) if (inside(r + dr, c + dc) && board[(r + dr) * N + c + dc] !== -1) near = true;
    if (near) out.push(i);
  }
  return out.length ? out : [((N * N) >> 1)];
}

export const rules = defineRules<GomokuState, GomokuAction, Record<string, never>>({
  id: "gomoku",
  name: "五目並べ",
  ...duoRules(),
  category: "classic",
  description: "順番に石を置いて、縦・横・ななめのどれかに5つ並べたら勝ち",
  howToPlay: [
    `${N}×${N} の盤の空いているマスに、順番に石を1つずつ置きます。`,
    "縦・横・ななめのどれかに、自分の石を5つ（以上）並べたら勝ち。",
    "盤がうまっても決まらなければ引き分けです。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({ ...duoBase(names), board: Array(N * N).fill(-1), turn: 0, moves: 0, last: null, winner: null, line: [], over: false }),
  ...turnRules(
    (s) => s.over,
    (s, a, player) => {
      if (a?.type !== "put" || !Number.isInteger(a.at) || a.at < 0 || a.at >= N * N || s.board[a.at] !== -1) return { ok: false, reason: "空いているマスを選んでね" };
      const board = s.board.map((x, i) => (i === a.at ? player : x));
      const line = fiveAt(board, a.at, player);
      const moves = s.moves + 1;
      const won = line.length > 0;
      const over = won || moves >= N * N;
      return { ok: true, state: { ...s, board, moves, last: a.at, line, winner: won ? player : null, over, turn: over ? s.turn : other(player) } };
    },
  ),
  getResult: (s) => (s.over ? { winner: s.winner, reason: s.winner === null ? "盤がうまりました" : `${labelOf(s.names, s.winner)}が5つ並べました` } : null),
  // CPU：自分が並ぶ価値と、相手に並ばれる価値（守り）の合計が一番大きいマス。弱いほど守りが甘く、ときどき適当
  cpuAction: (s, p, seed, level = 1) => {
    const rand = seededRandom(seed);
    const cands = candidates(s.board);
    if (slips(level, rand)) return { type: "put", at: pick(cands, rand) };
    const guard = [0.5, 0.9, 1][level] ?? 0.9;
    const scored = cands.map((at) => ({ at, v: valueAt(s.board, at, p) * 1.1 + valueAt(s.board, at, other(p)) * guard + rand() }));
    scored.sort((a, b) => b.v - a.v);
    return { type: "put", at: scored[0].at };
  },
});
