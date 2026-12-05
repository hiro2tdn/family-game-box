import type { ApplyResult, GameResult } from "../../platform/types";
import type { BoxesAction, BoxesOptions, BoxesSize, BoxesState, Grid } from "./types";

/** 席の呼び名（名前を入れていない席・CPU の席）。色は共通の席の色（styles.css の --seat0〜3） */
export const SEAT_NAMES = ["オレンジ", "あお", "ピンク", "みどり"];

/** 盤の大きさごとの、はこの並び（どれも縦長） */
export const GRIDS: Record<BoxesSize, Grid> = {
  small: { cols: 3, rows: 4 },
  medium: { cols: 4, rows: 6 },
  large: { cols: 5, rows: 7 },
};
export const SIZES = Object.keys(GRIDS) as BoxesSize[];

/** よこ線の数 */
export const hCount = (g: Grid) => (g.rows + 1) * g.cols;
/** 線の数（よこ＋たて） */
export const lineCount = (g: Grid) => hCount(g) + g.rows * (g.cols + 1);

/** 線の形：よこ線なら h、たて線なら v と、行・列 */
export function lineAt(g: Grid, line: number): { dir: "h" | "v"; r: number; c: number } {
  const H = hCount(g);
  if (line < H) return { dir: "h", r: Math.floor(line / g.cols), c: line % g.cols };
  const k = line - H;
  return { dir: "v", r: Math.floor(k / (g.cols + 1)), c: k % (g.cols + 1) };
}

export const hLine = (g: Grid, r: number, c: number) => r * g.cols + c;
export const vLine = (g: Grid, r: number, c: number) => hCount(g) + r * (g.cols + 1) + c;

/** はこの4辺の線の番号（上・下・左・右） */
export function sidesOf(g: Grid, box: number): number[] {
  const r = Math.floor(box / g.cols);
  const c = box % g.cols;
  return [hLine(g, r, c), hLine(g, r + 1, c), vLine(g, r, c), vLine(g, r, c + 1)];
}

/** 線に接するはこ（1つか2つ） */
export function boxesOf(g: Grid, line: number): number[] {
  const { dir, r, c } = lineAt(g, line);
  const list: number[] = [];
  if (dir === "h") {
    if (r > 0) list.push((r - 1) * g.cols + c);
    if (r < g.rows) list.push(r * g.cols + c);
  } else {
    if (c > 0) list.push(r * g.cols + c - 1);
    if (c < g.cols) list.push(r * g.cols + c);
  }
  return list;
}

/** はこの、引いてある辺の数 */
export function sideCount(g: Grid, lines: readonly number[], box: number): number {
  return sidesOf(g, box).filter((l) => lines[l] >= 0).length;
}

/** まだ引いていない線 */
export function openLines(lines: readonly number[]): number[] {
  const list: number[] = [];
  lines.forEach((p, i) => p < 0 && list.push(i));
  return list;
}

export function createInitialState(options: BoxesOptions, players: number, names: string[]): BoxesState {
  const { cols, rows } = GRIDS[SIZES.includes(options?.size) ? options.size : "medium"];
  const n = Math.max(2, Math.min(4, players));
  return {
    cols,
    rows,
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    lines: Array(lineCount({ cols, rows })).fill(-1),
    boxes: Array(cols * rows).fill(-1),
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
  for (const b of boxesOf(state, line)) {
    if (sideCount(state, lines, b) === 4) {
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
