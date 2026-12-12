import { expect, test } from "vitest";
import { isOver, layerOf, piecesOf, rules, SHRINK_ROUNDS, type PushState } from "../src/games/pushout/rules";

const play = (s: PushState, seed: number) => {
  const r = rules.applyAction(s, rules.cpuAction!(s, s.turn, seed, 1), s.turn);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

test("the ring shrinks and pieces left outside fall", () => {
  let s = rules.createInitialState({}, 1, 2, ["", ""]);
  // put a seat-0 piece on the outer layer just before the first shrink
  const cells = s.cells.map((p) => (p === 0 ? -1 : p));
  cells[0] = 0;
  cells[14] = 0;
  s = { ...s, cells, moves: SHRINK_ROUNDS * 2 - 1, turn: 1 };
  expect(layerOf(s)).toBe(0);
  s = play(s, 7);
  expect(layerOf(s)).toBe(1);
  expect(s.cells[0]).toBe(-1);
  expect(s.last?.fell).toContain(0);
  expect(piecesOf(s, 0)).toBe(1);
});

test("CPU games are always decided by pieces, not by the move limit", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 1; seed <= 30; seed++) {
      let s = rules.createInitialState({}, seed, n, Array(n).fill(""));
      for (let k = 0; !isOver(s); k++) s = play(s, seed * 1000 + k);
      const alive = Array.from({ length: n }, (_, p) => piecesOf(s, p)).filter((x) => x > 0).length;
      expect(alive).toBeLessThanOrEqual(1);
    }
  }
});
