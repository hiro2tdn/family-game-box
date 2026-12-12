import { expect, test } from "vitest";
import { apply, MAX_HEIGHT, rules, scoreOf, targetsOf, type StacksState } from "../src/games/stacks/rules";

const empty = (): StacksState => ({ ...rules.createInitialState({}, 1, 2, []), stacks: Array.from({ length: 36 }, () => []) });

test("every seat starts with the same number of pieces", () => {
  for (const n of [2, 3, 4]) {
    const s = rules.createInitialState({}, 1, n, []);
    const counts = Array.from({ length: n }, (_, p) => scoreOf(s, p));
    expect(new Set(counts).size).toBe(1);
  }
});

test("lifting k pieces moves exactly k cells", () => {
  const s = empty();
  s.stacks[7] = [1, 0];
  const t = targetsOf(s, 7);
  expect(t.get(8)).toBe(1);
  expect(t.get(9)).toBe(2);
  expect(t.has(10)).toBe(false);
  const n = apply(s, { type: "move", from: 7, to: 9 }, 0)!;
  expect(n.stacks[7]).toEqual([]);
  expect(n.stacks[9]).toEqual([1, 0]);
  expect(apply(s, { type: "move", from: 7, to: 8 }, 1)).toBeNull();
});

test("pieces pushed out at the bottom are taken or kept", () => {
  const s = empty();
  s.stacks[0] = [1, 0, 1].slice(0, MAX_HEIGHT);
  s.stacks[1] = [0];
  const n = apply(s, { type: "move", from: 1, to: 0 }, 0)!;
  expect(n.stacks[0].length).toBe(MAX_HEIGHT);
  expect(n.taken[0]).toBe(1);
  expect(n.last?.taken).toBe(1);
  // own piece at the bottom goes to the reserve, and the reserve can be placed
  const s2 = empty();
  s2.stacks[0] = [0, 1, 1];
  s2.stacks[1] = [0];
  const m = apply(s2, { type: "move", from: 1, to: 0 }, 0)!;
  expect(m.reserve[0]).toBe(1);
  const d = apply({ ...m, turn: 0 }, { type: "drop", at: 20 }, 0)!;
  expect(d.stacks[20]).toEqual([0]);
  expect(d.reserve[0]).toBe(0);
});
