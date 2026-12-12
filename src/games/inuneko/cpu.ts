/**
 * いぬねこ将棋の CPU。先読み（src/platform/search.ts）で、読める範囲で一番よい手を選ぶ。
 * 速く読むために、CPU の中だけで使う軽い盤（数の配列）に置き換えて読む。ルールはエンジン（engine.ts）と同じ
 * （テストでエンジンと突き合わせている）。
 * 局面の点：盤の駒と持ち駒の価値、王の前進ぐあい、駒の動ける先の数。
 * 同じくらいよい手が複数あるときは、シードの乱数で選ぶ（毎回同じ指し方にならないように）。
 */
import { pick } from "../../platform/kit/cpu";
import { slips } from "../../platform/kit/duo";
import { seededRandom } from "../../platform/random";
import type { CpuLevel } from "../../platform/types";
import { bestMoves, WIN_SCORE, type SearchGame, type SearchLimits } from "../../platform/search";
import { COLS, dirVector, goalRow, PIECES, positionKey, ROWS, unpromoted } from "./engine";
import type { InunekoAction, InunekoState, PlayerId } from "./types";

/** 1手で読む局面の数の上限（スマホでも一瞬で終わる程度） */
const MAX_NODES = 40_000;

const N = ROWS * COLS;
const IDS = Object.keys(PIECES);
const NP = IDS.length;
const KING = IDS.findIndex((id) => PIECES[id].isKing);
const PROMOTE = IDS.map((id) => (PIECES[id].promotesTo ? IDS.indexOf(PIECES[id].promotesTo!) : -1));
const UNPROMOTE = IDS.map((id) => IDS.indexOf(unpromoted(id)));

/** 駒の価値（盤の上。持ち駒は少し低め） */
const VALUE_BY_ID: Record<string, number> = { king: 0, diagonal: 30, straight: 50, pup: 10, grown: 40 };
const VALUE = IDS.map((id) => VALUE_BY_ID[id] ?? PIECES[id].moves.length * 8);

// マスの中身：0 は空き。駒は 1 + 持ち主 * NP + 駒の番号
const code = (owner: number, piece: number) => 1 + owner * NP + piece;
const ownerOf = (c: number) => ((c - 1) / NP) | 0;
const pieceOf = (c: number) => (c - 1) % NP;

/** TARGETS[中身][マス]：そのマスの駒が動ける先 */
const TARGETS: number[][][] = Array.from({ length: 1 + 2 * NP }, (_, c) =>
  Array.from({ length: N }, (_, sq) => {
    if (c === 0) return [];
    const owner = ownerOf(c) as PlayerId;
    const r = Math.floor(sq / COLS);
    const col = sq % COLS;
    const out: number[] = [];
    for (const d of PIECES[IDS[pieceOf(c)]].moves) {
      const [dr, dc] = dirVector(d, owner);
      const rr = r + dr;
      const cc = col + dc;
      if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) out.push(rr * COLS + cc);
    }
    return out;
  }),
);
/** 位置を表す文字列（エンジンの positionKey と同じ形。同じ局面3回で引き分けを見分けるため） */
const CELL_TEXT = Array.from({ length: 1 + 2 * NP }, (_, c) => (c === 0 ? "-" : `${ownerOf(c)}${IDS[pieceOf(c)]}`));

interface Pos {
  board: Int8Array;
  /** 持ち駒の数：hands[持ち主 * NP + 駒の番号] */
  hands: Int8Array;
  turn: number;
  /** 終わっていれば勝った席。引き分けは 2。終わっていなければ -1 */
  winner: number;
  key: string;
  /** 1つ前の局面（同じ局面の数を数えるため） */
  prev: Pos | null;
}

/** 手：動かす手は from * N + to、打つ手は N * N + 駒の番号 * N + to */
type Move = number;

function keyOf(board: Int8Array, hands: Int8Array, turn: number): string {
  let b = "";
  for (let r = 0; r < ROWS; r++) {
    if (r) b += "/";
    for (let c = 0; c < COLS; c++) b += (c ? "," : "") + CELL_TEXT[board[r * COLS + c]];
  }
  const hs: string[] = [];
  for (let p = 0; p < 2; p++) {
    const list: string[] = [];
    for (let i = 0; i < NP; i++) for (let k = 0; k < hands[p * NP + i]; k++) list.push(IDS[i]);
    hs.push(list.sort().join(","));
  }
  return `${b}#${hs.join("|")}#${turn}`;
}

function fromState(s: InunekoState): Pos {
  const board = new Int8Array(N);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = s.board[r][c];
      if (cell) board[r * COLS + c] = code(cell.owner, IDS.indexOf(cell.piece));
    }
  const hands = new Int8Array(2 * NP);
  for (const p of [0, 1]) for (const id of s.hands[p]) hands[p * NP + IDS.indexOf(id)]++;
  const winner = s.result ? (s.result.winner ?? 2) : -1;
  return { board, hands, turn: s.turn, winner, key: positionKey(s), prev: null };
}

function genMoves(p: Pos, capturesOnly = false): Move[] {
  const caps: Move[] = [];
  const quiet: Move[] = [];
  const me = p.turn;
  for (let sq = 0; sq < N; sq++) {
    const c = p.board[sq];
    if (c === 0 || ownerOf(c) !== me) continue;
    for (const to of TARGETS[c][sq]) {
      const t = p.board[to];
      if (t === 0) quiet.push(sq * N + to);
      else if (ownerOf(t) !== me) caps.push(sq * N + to);
    }
  }
  // 駒を取る手（価値の高い駒から）を先に読む
  caps.sort((a, b) => VALUE_OF_TARGET(p, b) - VALUE_OF_TARGET(p, a));
  if (capturesOnly) return caps;
  for (let i = 0; i < NP; i++) {
    if (p.hands[me * NP + i] === 0) continue;
    for (let to = 0; to < N; to++) if (p.board[to] === 0) quiet.push(N * N + i * N + to);
  }
  return caps.concat(quiet);
}
function VALUE_OF_TARGET(p: Pos, m: Move): number {
  const pc = pieceOf(p.board[m % N]);
  return pc === KING ? 1000 : VALUE[pc];
}

function kingOnGoal(board: Int8Array, owner: number): boolean {
  const row = goalRow(owner as PlayerId);
  for (let c = 0; c < COLS; c++) if (board[row * COLS + c] === code(owner, KING)) return true;
  return false;
}

function play(p: Pos, m: Move): Pos {
  const board = p.board.slice();
  const hands = p.hands.slice();
  const me = p.turn;
  const foe = 1 - me;
  let caught = false;
  if (m < N * N) {
    const from = (m / N) | 0;
    const to = m % N;
    const t = board[to];
    if (t !== 0) {
      if (pieceOf(t) === KING) caught = true;
      else hands[me * NP + UNPROMOTE[pieceOf(t)]]++;
    }
    let pc = pieceOf(board[from]);
    if (PROMOTE[pc] >= 0 && ((to / COLS) | 0) === goalRow(me as PlayerId)) pc = PROMOTE[pc];
    board[from] = 0;
    board[to] = code(me, pc);
  } else {
    const piece = ((m - N * N) / N) | 0;
    const to = m % N;
    hands[me * NP + piece]--;
    board[to] = code(me, piece);
  }
  const key = keyOf(board, hands, foe);
  const next: Pos = { board, hands, turn: foe, winner: -1, key, prev: p };
  if (caught) next.winner = me;
  else if (kingOnGoal(board, foe)) next.winner = foe;
  else if (repeats(next) >= 3) next.winner = 2;
  return next;
}

/** 読み始めの局面までの出現回数 */
let rootCounts: Record<string, number> = {};
let root: Pos | null = null;
function repeats(p: Pos): number {
  let n = 0;
  for (let q: Pos | null = p; q && q !== root; q = q.prev) if (q.key === p.key) n++;
  return n + (rootCounts[p.key] ?? 0);
}

function evaluate(p: Pos, me: number): number {
  let score = 0;
  for (let sq = 0; sq < N; sq++) {
    const c = p.board[sq];
    if (c === 0) continue;
    const owner = ownerOf(c);
    const pc = pieceOf(c);
    let v = VALUE[pc] + 2 * TARGETS[c][sq].length;
    if (pc === KING) v += 4 * (ROWS - 1 - Math.abs(goalRow(owner as PlayerId) - ((sq / COLS) | 0)));
    score += owner === me ? v : -v;
  }
  for (let o = 0; o < 2; o++)
    for (let i = 0; i < NP; i++) score += (o === me ? 1 : -1) * p.hands[o * NP + i] * VALUE[i] * 0.8;
  return score + (p.turn === me ? 5 : -5);
}

const inunekoSearch: SearchGame<Pos, Move> = {
  moves: (p) => genMoves(p),
  captures: (p) => genMoves(p, true),
  hash: (p) => p.key,
  play,
  turn: (p) => p.turn,
  terminal: (p, me) => (p.winner < 0 ? null : p.winner === 2 ? 0 : p.winner === me ? WIN_SCORE : -WIN_SCORE),
  evaluate,
  same: (a, b) => a === b,
};

function toAction(m: Move): InunekoAction {
  const pos = (sq: number): [number, number] => [Math.floor(sq / COLS), sq % COLS];
  if (m < N * N) return { type: "move", from: pos((m / N) | 0), to: pos(m % N) };
  return { type: "drop", piece: IDS[((m - N * N) / N) | 0], to: pos(m % N) };
}

/** テスト用：CPU の中の盤で、指せる手と指したあとの局面（エンジンと同じになるか確かめる） */
export const internals = {
  fromState,
  moves: (s: InunekoState) => genMoves(fromState(s)).map(toAction),
  play: (s: InunekoState, a: InunekoAction) => {
    rootCounts = s.positions;
    const p = fromState(s);
    root = p;
    const m = genMoves(p).find((x) => JSON.stringify(toAction(x)) === JSON.stringify(a));
    if (m === undefined) return null;
    const q = play(p, m);
    return { key: q.key, winner: q.winner };
  },
};

/**
 * 強さごとの読み方（弱い・普通・強い）。弱いは1手先だけ見て、ときどき適当に指す（slips）。
 * 普通は少しだけ読む。強いは読める範囲で一番よい手
 */
const LIMITS: SearchLimits[] = [
  { maxNodes: MAX_NODES, maxDepth: 1 },
  { maxNodes: MAX_NODES / 10, maxDepth: 3 },
  { maxNodes: MAX_NODES, maxDepth: 40 },
];

export function cpuAction(state: InunekoState, player: number, seed: number, level: CpuLevel = 2): InunekoAction {
  // 読み始めの局面の、これまでの出現回数（エンジンが数えている）。読み始めの局面自身はそこに含まれている
  rootCounts = { ...state.positions };
  root = fromState(state);
  const rand = seededRandom(seed);
  if (slips(level, rand)) return toAction(pick(genMoves(root), rand));
  const best = bestMoves(inunekoSearch, root, player, LIMITS[level]);
  return toAction(pick(best, rand));
}
