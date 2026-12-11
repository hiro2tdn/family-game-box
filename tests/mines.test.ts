import { expect, test } from "vitest";
import { AUTO, countAt, G, PENALTY, rules } from "../src/games/mines/rules";

const start = (seed = 3) => rules.createInitialState({}, seed, 2, []);

test("opening a 0 cell scores only 1 point; the cells it opens around it score for nobody", () => {
  for (let seed = 1; seed < 50; seed++) {
    const s = start(seed);
    const zero = s.mines.findIndex((m, i) => !m && countAt(s, i) === 0);
    if (zero < 0) continue;
    const r = rules.applyAction(s, { type: "open", at: zero }, 0);
    if (!r.ok) throw new Error("bad");
    expect(r.state.scores).toEqual([1, 0]);
    expect(r.state.open[zero]).toBe(0);
    expect(r.state.open.filter((o) => o === AUTO).length).toBeGreaterThan(0);
    return;
  }
  throw new Error("no 0 cell found");
});

test("opening a number cell scores that number; a mine loses points", () => {
  const s = start();
  const num = s.mines.findIndex((m, i) => !m && countAt(s, i) > 0);
  const r = rules.applyAction(s, { type: "open", at: num }, 0);
  if (!r.ok) throw new Error("bad");
  expect(r.state.scores[0]).toBe(countAt(s, num));
  const mine = s.mines.indexOf(true);
  const r2 = rules.applyAction(r.state, { type: "open", at: mine }, 1);
  if (!r2.ok) throw new Error("bad");
  expect(r2.state.scores[1]).toBe(-PENALTY);
  expect(G.cols * G.rows).toBe(s.open.length);
});
