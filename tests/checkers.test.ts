import { expect, test } from "vitest";
import { movesOf, N, QUIET_MOVES, rules, type CheckersState } from "../src/games/checkers/rules";

const at = (r: number, c: number) => r * N + c;
const empty = (): CheckersState => ({ ...rules.createInitialState({}, 1, 2, []), board: Array(N * N).fill(null) });

test("a king flies along a diagonal and captures from a distance", () => {
  const s = empty();
  s.board[at(7, 0)] = { seat: 0, king: true };
  s.board[at(4, 3)] = { seat: 1, king: false };
  s.board[at(0, 1)] = { seat: 1, king: false };
  const ms = movesOf(s, 0);
  // capturing is mandatory: only landings beyond (4,3) on the same diagonal
  expect(ms.map((m) => m.to).sort((a, b) => a - b)).toEqual([at(0, 7), at(1, 6), at(2, 5), at(3, 4)]);
  const r = rules.applyAction(s, { type: "move", from: at(7, 0), to: at(2, 5) }, 0);
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.state.board[at(4, 3)]).toBeNull();
});

test("30 moves without a capture end the game by piece count", () => {
  const s = empty();
  s.board[at(7, 0)] = { seat: 0, king: true };
  s.board[at(7, 2)] = { seat: 0, king: true };
  s.board[at(0, 7)] = { seat: 1, king: true };
  const t = { ...s, quiet: QUIET_MOVES - 1 };
  const r = rules.applyAction(t, { type: "move", from: at(7, 0), to: at(6, 1) }, 0);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(rules.getResult(r.state)?.winner).toBe(0);
});
