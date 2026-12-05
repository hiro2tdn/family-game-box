import { pickBest } from "../../platform/kit/cpu";
import { DIRS8, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * はさんで5つ：石を順番においていく。たて・よこ・ななめに5つならべたら勝ち。
 * ほかの人の石2つを、自分の石ではさむと取れる。石を10こ取った人も勝ち
 */
export const G = { cols: 9, rows: 11 };
export const LINE = 5;
export const CAPTURE_WIN = 10;

export interface GomokuState extends PartyBase {
  board: number[];
  turn: number;
  captured: number[];
  winner: number;
  last: number;
  winLine: number[] | null;
}
export type GomokuAction = { type: "put"; at: number };

/** その石でできた、5つ以上のならび */
export function lineAt(board: number[], at: number): number[] | null {
  const p = board[at];
  const { r, c } = rcOf(G, at);
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [at];
    for (const sgn of [1, -1]) {
      let rr = r + dr * sgn;
      let cc = c + dc * sgn;
      while (inGrid(G, rr, cc) && board[idxOf(G, rr, cc)] === p) {
        cells.push(idxOf(G, rr, cc));
        rr += dr * sgn;
        cc += dc * sgn;
      }
    }
    if (cells.length >= LINE) return cells;
  }
  return null;
}
/** その石ではさんで取れる石 */
export function capturesAt(board: number[], at: number, p: number): number[] {
  const { r, c } = rcOf(G, at);
  const out: number[] = [];
  for (const [dr, dc] of DIRS8) {
    const a = [r + dr, c + dc];
    const b = [r + dr * 2, c + dc * 2];
    const e = [r + dr * 3, c + dc * 3];
    if (![a, b, e].every(([rr, cc]) => inGrid(G, rr, cc))) continue;
    const va = board[idxOf(G, a[0], a[1])];
    const vb = board[idxOf(G, b[0], b[1])];
    if (va >= 0 && va !== p && vb >= 0 && vb !== p && board[idxOf(G, e[0], e[1])] === p) out.push(idxOf(G, a[0], a[1]), idxOf(G, b[0], b[1]));
  }
  return out;
}
export const isOver = (s: GomokuState) => s.winner >= 0 || s.board.every((b) => b >= 0);

export const rules = defineRules<GomokuState, GomokuAction, Record<string, never>>({
  id: "gomoku",
  name: "はさんで5つ",
  category: "board",
  description: "石をおいて、たて・よこ・ななめに5つならべたら勝ち。ほかの人の石2つをはさむと取れる。10こ取っても勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、あいているところへ石を1つおきます。たて・よこ・ななめに5つならんだら勝ち。",
    "ほかの人の石2つ（だれの石でも。まぜてもよい）を、自分の石ではさむと、その2つを取れます。",
    `石を${CAPTURE_WIN}こ取った人も勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, board: Array(G.cols * G.rows).fill(-1), turn: 0, captured: Array(base.players).fill(0), winner: -1, last: -1, winLine: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "put" || !Number.isInteger(a.at) || s.board[a.at] !== -1) return { ok: false, reason: "そこにはおけません" };
    const board = s.board.slice();
    board[a.at] = player;
    const caps = capturesAt(board, a.at, player);
    for (const i of caps) board[i] = -1;
    const captured = s.captured.map((c, i) => (i === player ? c + caps.length : c));
    const line = lineAt(board, a.at);
    const winner = line || captured[player] >= CAPTURE_WIN ? player : -1;
    return { ok: true, state: { ...s, board, captured, winner, last: a.at, winLine: line, turn: nextSeat(s, player) } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (s.winner >= 0 ? { winner: s.winner, reason: s.winLine ? `${labelOf(s.names, s.winner)}が5つならべた` : `${labelOf(s.names, s.winner)}が${CAPTURE_WIN}こ取った` } : isOver(s) ? { winner: null, reason: "おくところがなくなった（引き分け）" } : null),
  // CPU：勝てる手 → ほかの人の4つをとめる → 取れる → ならびをのばす
  cpuAction: (s, p, seed) => {
    const empty = s.board.map((b, i) => (b === -1 ? i : -1)).filter((i) => i >= 0);
    const near = empty.filter((i) => {
      const { r, c } = rcOf(G, i);
      return DIRS8.some(([dr, dc]) => inGrid(G, r + dr, c + dc) && s.board[idxOf(G, r + dr, c + dc)] >= 0);
    });
    const cand = near.length ? near : [idxOf(G, Math.floor(G.rows / 2), Math.floor(G.cols / 2))].filter((i) => s.board[i] === -1).concat(empty.slice(0, 1));
    const runLen = (board: number[], at: number) => {
      const { r, c } = rcOf(G, at);
      let best = 1;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        let n = 1;
        for (const sgn of [1, -1]) {
          let rr = r + dr * sgn;
          let cc = c + dc * sgn;
          while (inGrid(G, rr, cc) && board[idxOf(G, rr, cc)] === board[at]) {
            n++;
            rr += dr * sgn;
            cc += dc * sgn;
          }
        }
        best = Math.max(best, n);
      }
      return best;
    };
    const at = pickBest(cand, (i) => {
      const b = s.board.slice();
      b[i] = p;
      let v = runLen(b, i) * 3 + capturesAt(b, i, p).length * 4;
      if (runLen(b, i) >= LINE) v += 1000;
      // ほかの人がここにおいたら長くなるか
      for (let q = 0; q < s.players; q++) {
        if (q === p) continue;
        const o = s.board.slice();
        o[i] = q;
        const l = runLen(o, i);
        if (l >= LINE) v += 500;
        else if (l === 4) v += 40;
        else if (l === 3) v += 5;
      }
      return v;
    }, seededRandom(seed));
    return { type: "put", at };
  },
});
