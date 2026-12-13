import { assert, test } from "vitest";
import { goalOf, GOAL, MIN_GOAL, rules, type TsunaState } from "../src/games/tsunahiki/rules";

test("綱引き：同じ強さで引き合っても、線が寄ってきて必ず決着がつく", () => {
  let s = rules.createInitialState({}, 1, 2, ["あ", "い"]) as TsunaState;
  let steps = 0;
  while (s.match === 0) {
    const r = rules.applyAction(s, { type: "pull", match: 0, n: 8 }, steps % 2);
    assert.isTrue(r.ok);
    if (r.ok) s = r.state;
    steps++;
    assert.isBelow(steps, 200);
  }
  assert.equal(s.last?.match, 0);
  assert.equal(s.pulled, 0);
  assert.equal(goalOf({ pulled: 0 }), GOAL);
  assert.equal(goalOf({ pulled: 100000 }), MIN_GOAL);
});
