import piecesJson from "./pieces.json";
import type {
  Cell,
  Dir,
  InunekoAction,
  InunekoOptions,
  InunekoState,
  PieceDef,
  PlayerId,
  Pos,
} from "./types";

export const ROWS = 4;
export const COLS = 3;

// ---- 駒定義（pieces.json を読むだけ。エンジンは駒の中身を直書きしない） ----

export const PIECES: Record<string, PieceDef> = Object.fromEntries(
  (piecesJson.pieces as PieceDef[]).map((p) => [p.id, p]),
);

/** チーム名（席番号順）。縁の色の名前：席0＝オレンジ、席1＝青（どちらのチームにも犬と猫がいる）。どちらが先に指すかは開始オプションで決める */
export const TEAM_NAMES: string[] = piecesJson.teams.map((t) => t.name);

export function pieceDef(id: string): PieceDef {
  const def = PIECES[id];
  if (!def) throw new Error(`unknown piece: ${id}`);
  return def;
}

/** 持ち駒にするときの未成りの駒id（成り駒を取ったら元に戻す） */
export function unpromoted(id: string): string {
  const base = Object.values(PIECES).find((p) => p.promotesTo === id);
  return base ? base.id : id;
}

// 席0（オレンジ）は下側から上へ進む。席1（青）は 180° 反転。
const DIR_VEC: Record<Dir, [number, number]> = {
  N: [-1, 0],
  NE: [-1, 1],
  E: [0, 1],
  SE: [1, 1],
  S: [1, 0],
  SW: [1, -1],
  W: [0, -1],
  NW: [-1, -1],
};

export function dirVector(dir: Dir, owner: PlayerId): [number, number] {
  const [dr, dc] = DIR_VEC[dir];
  return owner === 0 ? [dr, dc] : [-dr, -dc];
}

/** 相手陣の1段目（到達目標の行） */
export function goalRow(owner: PlayerId): number {
  return owner === 0 ? 0 : ROWS - 1;
}

export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);
const inBoard = (r: number, c: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS;

// ---- 初期状態 ----

/** 先手を決める。ランダムはシードから決めるので、同じシードなら必ず同じ結果（決定的） */
export function firstPlayer(options: InunekoOptions, seed: number): PlayerId {
  if (options.first === "cat") return 1;
  if (options.first === "random") return (Math.abs(Math.trunc(seed)) % 2) as PlayerId;
  return 0;
}

export function createInitialState(first: PlayerId = 0): InunekoState {
  const board: (Cell | null)[][] = Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => null),
  );
  // 青（席1・上）：縦横駒・王・斜め駒／子駒。オレンジ（席0・下）はその 180° 反転。
  board[0] = [
    { piece: "straight", owner: 1 },
    { piece: "king", owner: 1 },
    { piece: "diagonal", owner: 1 },
  ];
  board[1][1] = { piece: "pup", owner: 1 };
  board[2][1] = { piece: "pup", owner: 0 };
  board[3] = [
    { piece: "diagonal", owner: 0 },
    { piece: "king", owner: 0 },
    { piece: "straight", owner: 0 },
  ];

  const state: InunekoState = {
    board,
    hands: [[], []],
    turn: first,
    positions: {},
    result: null,
    lastMove: null,
  };
  state.positions[positionKey(state)] = 1;
  return state;
}

export function positionKey(s: InunekoState): string {
  const b = s.board
    .map((row) => row.map((c) => (c ? `${c.owner}${c.piece}` : "-")).join(","))
    .join("/");
  const h = s.hands.map((hand) => [...hand].sort().join(",")).join("|");
  return `${b}#${h}#${s.turn}`;
}

// ---- 合法手 ----

export function movesFrom(state: InunekoState, from: Pos): Pos[] {
  const cell = state.board[from[0]]?.[from[1]];
  if (!cell) return [];
  const out: Pos[] = [];
  for (const dir of pieceDef(cell.piece).moves) {
    const [dr, dc] = dirVector(dir, cell.owner);
    const r = from[0] + dr;
    const c = from[1] + dc;
    if (!inBoard(r, c)) continue;
    const target = state.board[r][c];
    if (target && target.owner === cell.owner) continue;
    out.push([r, c]);
  }
  return out;
}

export function dropTargets(state: InunekoState): Pos[] {
  const out: Pos[] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) if (!state.board[r][c]) out.push([r, c]);
  return out;
}

export function legalActions(state: InunekoState): InunekoAction[] {
  if (state.result) return [];
  const actions: InunekoAction[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = state.board[r][c];
      if (cell && cell.owner === state.turn) {
        for (const to of movesFrom(state, [r, c])) actions.push({ type: "move", from: [r, c], to });
      }
    }
  }
  const kinds = [...new Set(state.hands[state.turn])];
  for (const piece of kinds) {
    for (const to of dropTargets(state)) actions.push({ type: "drop", piece, to });
  }
  return actions;
}

// ---- 指し手の適用 ----

export type ApplyResult =
  | { ok: true; state: InunekoState }
  | { ok: false; reason: string };

const isPos = (p: unknown): p is Pos =>
  Array.isArray(p) &&
  p.length === 2 &&
  Number.isInteger(p[0]) &&
  Number.isInteger(p[1]) &&
  inBoard(p[0] as number, p[1] as number);

function clone(s: InunekoState): InunekoState {
  return {
    board: s.board.map((row) => row.map((c) => (c ? { ...c } : null))),
    hands: [[...s.hands[0]], [...s.hands[1]]],
    turn: s.turn,
    positions: { ...s.positions },
    result: s.result,
    lastMove: s.lastMove,
  };
}

export function applyAction(
  state: InunekoState,
  action: InunekoAction,
  player: PlayerId,
): ApplyResult {
  if (state.result) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== state.turn) return { ok: false, reason: "相手の手番です" };
  if (!action || typeof action !== "object") return { ok: false, reason: "その操作はできません" };

  const s = clone(state);
  const me = state.turn;
  const foe = other(me);
  let capturedKing = false;

  if (action.type === "move") {
    if (!isPos(action.from) || !isPos(action.to)) return { ok: false, reason: "盤の外です" };
    const cell = s.board[action.from[0]][action.from[1]];
    if (!cell || cell.owner !== me) return { ok: false, reason: "自分の駒ではありません" };
    const legal = movesFrom(state, action.from).some(
      ([r, c]) => r === action.to[0] && c === action.to[1],
    );
    if (!legal) return { ok: false, reason: "その駒はそこへ動けません" };

    const [tr, tc] = action.to;
    const target = s.board[tr][tc];
    if (target) {
      const def = pieceDef(target.piece);
      if (def.isKing) {
        capturedKing = true;
      } else {
        s.hands[me].push(unpromoted(target.piece));
      }
    }
    s.board[action.from[0]][action.from[1]] = null;
    const promo = pieceDef(cell.piece).promotesTo;
    s.board[tr][tc] = {
      piece: promo && tr === goalRow(me) ? promo : cell.piece,
      owner: me,
    };
    s.lastMove = { from: action.from, to: action.to };
  } else if (action.type === "drop") {
    if (!isPos(action.to)) return { ok: false, reason: "盤の外です" };
    const idx = s.hands[me].indexOf(action.piece);
    if (idx < 0) return { ok: false, reason: "その持ち駒はありません" };
    if (s.board[action.to[0]][action.to[1]]) return { ok: false, reason: "空きマスではありません" };
    s.hands[me].splice(idx, 1);
    s.board[action.to[0]][action.to[1]] = { piece: action.piece, owner: me };
    s.lastMove = { from: null, to: action.to };
  } else {
    return { ok: false, reason: "その操作はできません" };
  }

  s.turn = foe;

  // 終了判定：キャッチ → トライ → 千日手
  if (capturedKing) {
    s.result = { winner: me, reason: "catch" };
  } else if (kingOnGoal(s, foe)) {
    // 相手の王駒が前の手で相手陣1段目に入っており、今の手で取られなかった
    s.result = { winner: foe, reason: "try" };
  } else {
    const key = positionKey(s);
    s.positions[key] = (s.positions[key] ?? 0) + 1;
    if (s.positions[key] >= 3) s.result = { winner: null, reason: "repetition" };
  }
  return { ok: true, state: s };
}

function kingOnGoal(s: InunekoState, owner: PlayerId): boolean {
  const row = s.board[goalRow(owner)];
  return row.some((c) => c && c.owner === owner && pieceDef(c.piece).isKing);
}
