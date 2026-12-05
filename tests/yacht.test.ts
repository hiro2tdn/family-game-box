import assert from "node:assert/strict";
import { cpuAction } from "../src/games/yacht/cpu";
import { applyAction, BONUS, CATEGORIES, createInitialState, getResult, getTurn, ROLLS, scoreFor, totalOf, type YachtState } from "../src/games/yacht/engine";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): YachtState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

test("役の点", () => {
  assert.equal(scoreFor([1, 1, 3, 4, 1], 0), 3);
  assert.equal(scoreFor([6, 6, 3, 4, 1], 5), 12);
  assert.equal(scoreFor([6, 6, 3, 4, 1], 6), 20);
  assert.equal(scoreFor([5, 5, 5, 5, 2], 7), 22);
  assert.equal(scoreFor([5, 5, 5, 2, 2], 7), 0);
  assert.equal(scoreFor([5, 5, 5, 2, 2], 8), 19);
  assert.equal(scoreFor([4, 4, 4, 4, 4], 8), 20, "5つ同じも3つと2つ");
  assert.equal(scoreFor([1, 2, 3, 4, 6], 9), 15);
  assert.equal(scoreFor([3, 4, 5, 6, 6], 9), 15);
  assert.equal(scoreFor([1, 2, 3, 5, 6], 9), 0);
  assert.equal(scoreFor([2, 3, 4, 5, 6], 10), 30);
  assert.equal(scoreFor([1, 2, 3, 4, 6], 10), 0);
  assert.equal(scoreFor([3, 3, 3, 3, 3], 11), 50);
  assert.equal(scoreFor([3, 3, 3, 3, 2], 11), 0);
});

test("ボーナス：1〜6の目の合計が63以上で35点", () => {
  const row = [3, 6, 9, 12, 15, 18, 0, 0, 0, 0, 0, 0];
  assert.equal(totalOf(row), 63 + BONUS);
  row[0] = 2;
  assert.equal(totalOf(row), 62);
});

test("1回の番に3回まで。のこしたサイコロは変わらない。点をつけたら次の人", () => {
  let s = createInitialState(5, 2, []);
  assert.equal(applyAction(s, { type: "score", cat: 0 }, 0).ok, false, "ふる前");
  s = ok(applyAction(s, { type: "roll", hold: [true, true, true, true, true] }, 0));
  assert.ok(s.dice.every((d) => d >= 1 && d <= 6), "1回目はぜんぶふる");
  const keep = s.dice.slice(0, 2);
  s = ok(applyAction(s, { type: "roll", hold: [true, true, false, false, false] }, 0));
  assert.deepEqual(s.dice.slice(0, 2), keep);
  assert.equal(applyAction(s, { type: "roll", hold: [true, true, true, true, true] }, 0).ok, false, "ふるサイコロがない");
  s = ok(applyAction(s, { type: "roll" }, 0));
  assert.equal(s.left, 0);
  assert.equal(applyAction(s, { type: "roll" }, 0).ok, false, "4回目");
  const pts = scoreFor(s.dice, 6);
  s = ok(applyAction(s, { type: "score", cat: 6 }, 0));
  assert.equal(s.sheet[0][6], pts);
  assert.equal(s.turn, 1);
  assert.equal(s.left, ROLLS);
  s = ok(applyAction(s, { type: "roll" }, 1));
  s = ok(applyAction(s, { type: "score", cat: 0 }, 1));
  s = ok(applyAction(s, { type: "roll" }, 0));
  assert.equal(applyAction(s, { type: "score", cat: 6 }, 0).ok, false, "つけた役にはもうつけられない");
});

test("CPU どうしで最後まで遊べる（2〜4人）。表がうまったら終わり", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 0; seed < 4; seed++) {
      let s = createInitialState(seed, n, []);
      let k = 0;
      while (getTurn(s) >= 0) {
        const t = getTurn(s);
        s = ok(applyAction(s, cpuAction(s, t, mixSeed(seed, k)), t));
        assert.ok(k++ < CATEGORIES.length * n * 4);
      }
      assert.ok(s.sheet.every((row) => row.every((x) => x !== null)));
      const r = getResult(s)!;
      assert.equal(r.details?.length, n);
      // CPU はそれなりに点をとる
      assert.ok(Math.max(...s.sheet.map(totalOf)) > 100);
    }
  }
});

done();
