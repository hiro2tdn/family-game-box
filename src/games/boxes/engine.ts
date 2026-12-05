import type { ApplyResult, GameResult } from "../../platform/types";
import type { BoxesAction, BoxesOptions, BoxesSize, BoxesState } from "./types";

/** 席の呼び名（名前を入れていない席・CPU の席）。色は共通の席の色（styles.css の --seat0〜3） */
export const SEAT_NAMES = ["オレンジ", "あお", "ピンク", "みどり"];

export const SIZES: BoxesSize[] = [3, 4, 5];

/** よこ線の数 */
export const hCount = (size: number) => (size + 1) * size;
/** 線の数（よこ＋たて） */
export const lineCount = (size: number) => 2 * (size + 1) * size;

/** 線の形：よこ線なら h、たて線なら v と、行・列 */
export function lineAt(size: number, line: number): { dir: "h" | "v"; r: number; c: number } {
  const H = hCount(size);
  if (line < H) return { dir: "h", r: Math.floor(line / size), c: line % size };
  const k = line - H;
  return { dir: "v", r: Math.floor(k / (size + 1)), c: k % (size + 1) };
}

export const hLine = (size: number, r: number, c: number) => r * size + c;
export const vLine = (size: number, r: number, c: number) => hCount(size) + r * (size + 1) + c;

/** はこの4辺の線の番号（上・下・左・右） */
export function sidesOf(size: number, box: number): number[] {
  const r = Math.floor(box / size);
  const c = box % size;
  return [hLine(size, r, c), hLine(size, r + 1, c), vLine(size, r, c), vLine(size, r, c + 1)];
}

/** 線に接するはこ（1つか2つ） */
export function boxesOf(size: number, line: number): number[] {
  const { dir, r, c } = lineAt(size, line);
  const list: number[] = [];
  if (dir === "h") {
    if (r > 0) list.push((r - 1) * size + c);
    if (r < size) list.push(r * size + c);
  } else {
    if (c > 0) list.push(r * size + c - 1);
    if (c < size) list.push(r * size + c);
  }
  return list;
}

/** はこの、引いてある辺の数 */
export function sideCount(size: number, lines: readonly number[], box: number): number {
  return sidesOf(size, box).filter((l) => lines[l] >= 0).length;
}

/** まだ引いていない線 */
export function openLines(lines: readonly number[]): number[] {
  const list: number[] = [];
  lines.forEach((p, i) => p < 0 && list.push(i));
  return list;
}

export function createInitialState(options: BoxesOptions, players: number, names: string[]): BoxesState {
  const size = SIZES.includes(options?.size) ? options.size : 4;
  const n = Math.max(2, Math.min(4, players));
  return {
    size,
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    lines: Array(lineCount(size)).fill(-1),
    boxes: Array(size * size).fill(-1),
    turn: 0,
    last: null,
  };
}

export function applyAction(state: BoxesState, action: BoxesAction, player: number): ApplyResult<BoxesState> {
  if (isOver(state)) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== state.turn) return { ok: false, reason: "まだあなたの番ではありません" };
  const line = action?.type === "line" ? action.line : -1;
  if (!Number.isInteger(line) || line < 0 || line >= state.lines.length) return { ok: false, reason: "そこには引けません" };
  if (state.lines[line] >= 0) return { ok: false, reason: "その線はもう引いてあります" };
  const lines = [...state.lines];
  lines[line] = player;
  const boxes = [...state.boxes];
  const made: number[] = [];
  for (const b of boxesOf(state.size, line)) {
    if (sideCount(state.size, lines, b) === 4) {
      boxes[b] = player;
      made.push(b);
    }
  }
  // はこを取ったら、もう一度同じ人の番
  const turn = made.length > 0 ? player : (player + 1) % state.players;
  return { ok: true, state: { ...state, lines, boxes, turn, last: { line, player, made } } };
}

export const isOver = (state: BoxesState) => state.boxes.every((b) => b >= 0);

/** 席ごとのはこの数 */
export function scoresOf(state: BoxesState): number[] {
  const s = Array(state.players).fill(0);
  for (const b of state.boxes) if (b >= 0) s[b]++;
  return s;
}

export function getTurn(state: BoxesState): number {
  return isOver(state) ? -1 : state.turn;
}

export function getResult(state: BoxesState): GameResult | null {
  if (!isOver(state)) return null;
  const scores = scoresOf(state);
  const best = Math.max(...scores);
  const top = scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0);
  const label = (i: number) => state.names[i] || SEAT_NAMES[i];
  const order = scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s || a.i - b.i);
  const details = order.map(({ s, i }) => `${scores.filter((x) => x > s).length + 1}位　${label(i)}　${s}こ`);
  const reason = `はこの数（全部で${state.boxes.length}こ）`;
  if (top.length === state.players) return { winner: null, reason, details };
  if (top.length === 1) return { winner: top[0], reason, details };
  // 1位が何人かいるとき：その人たちみんなの勝ち
  return { winner: null, winners: top, reason, details };
}
