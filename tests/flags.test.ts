import assert from "node:assert/strict";
import { test } from "vitest";
import { DRAWN, flagsOf, rules, type FlagsState } from "../src/games/flags/rules";

// カード番号 = マーク × 10 + (数 - 1)
const base = (): FlagsState => {
  const s = rules.createInitialState({}, 1, 2, []);
  return { ...s, turn: 0, hands: [[4, 30, 31, 32, 33, 34], [20, 21, 22, 23, 24, 25]] };
};

test("同じ役・同じ合計なら引き分けで、どちらもはたを取れない（先にそろえても勝てない）", () => {
  const s = base();
  s.lines[0] = [[2, 3], [12, 13, 14]]; // 相手が先に 3・4・5 をそろえている
  const r = rules.applyAction(s, { type: "play", card: 4, flag: 0 }, 0); // こちらも別のマークの 3・4・5
  assert.ok(r.ok);
  assert.equal(r.state.owner[0], DRAWN);
  assert.equal(flagsOf(r.state, 0), 0);
  assert.equal(flagsOf(r.state, 1), 0);
  assert.equal(r.state.winner, null);
  // 引き分けのはたにはもう出せない
  const r2 = rules.applyAction(r.state, { type: "play", card: 20, flag: 0 }, 1);
  assert.equal(r2.ok, false);
});

test("全部のはたが決まったら、取った本数が多い人の勝ち（引き分けのはたは数えない）", () => {
  const s = base();
  s.owner = [0, 0, 1, DRAWN, -1];
  s.lines[4] = [[2, 3], [12, 13, 14]];
  const r = rules.applyAction(s, { type: "play", card: 4, flag: 4 }, 0);
  assert.ok(r.ok);
  assert.equal(r.state.owner[4], DRAWN);
  assert.equal(r.state.winner, 0);
  assert.deepEqual(rules.getResult(r.state)?.winner, 0);
});
