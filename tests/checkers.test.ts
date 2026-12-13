import { expect, test } from "vitest";
import { movesOf, N, QUIET_MOVES, rules, type CheckersState } from "../src/games/checkers/rules";

const at = (r: number, c: number) => r * N + c;
const empty = (): CheckersState => ({ ...rules.createInitialState({}, 1, 2, []), board: Array(N * N).fill(null) });

test("a king moves one step diagonally, also backward", () => {
  const s = empty();
  s.board[at(4, 3)] = { seat: 0, king: true };
  s.board[at(0, 1)] = { seat: 1, king: false };
  const ms = movesOf(s, 0);
  expect(ms.map((m) => m.to).sort((a, b) => a - b)).toEqual([at(3, 2), at(3, 4), at(5, 2), at(5, 4)]);
});

test("a king captures only an adjacent piece, also backward", () => {
  const s = empty();
  s.board[at(2, 3)] = { seat: 0, king: true };
  s.board[at(3, 4)] = { seat: 1, king: false };
  s.board[at(6, 1)] = { seat: 1, king: false };
  const ms = movesOf(s, 0);
  expect(ms.map((m) => m.to)).toEqual([at(4, 5)]);
  const r = rules.applyAction(s, { type: "move", from: at(2, 3), to: at(4, 5) }, 0);
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.state.board[at(3, 4)]).toBeNull();
});

test("40 moves each with no capture and only king moves is a draw", () => {
  const s = empty();
  s.board[at(7, 0)] = { seat: 0, king: true };
  s.board[at(7, 2)] = { seat: 0, king: true };
  s.board[at(0, 7)] = { seat: 1, king: true };
  const t = { ...s, quiet: QUIET_MOVES - 1 };
  const r = rules.applyAction(t, { type: "move", from: at(7, 0), to: at(6, 1) }, 0);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(rules.getResult(r.state)?.winner).toBeNull();
  // キングでないコマが動けば数え直し
  const u = { ...s, quiet: QUIET_MOVES - 1 };
  u.board[at(6, 5)] = { seat: 0, king: false };
  const r2 = rules.applyAction(u, { type: "move", from: at(6, 5), to: at(5, 4) }, 0);
  expect(r2.ok && r2.state.quiet).toBe(0);
});
