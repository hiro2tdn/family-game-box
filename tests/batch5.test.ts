import { assert, test } from "vitest";
import { winnerOf } from "../src/games/auction/rules";
import { rules as cave, type CaveState } from "../src/games/cave/rules";
import { penaltyOf, place } from "../src/games/rowcards/rules";
import { dishPoints, puddingPoints } from "../src/games/sushi/rules";

test("数字オークション：同じ数は打ち消しあい、マイナスは一番小さい数がもらう", () => {
  assert.equal(winnerOf([15, 15, 3], 8), 2);
  assert.equal(winnerOf([15, 14, 3], 8), 0);
  assert.equal(winnerOf([15, 14, 3], -4), 2);
  assert.equal(winnerOf([5, 5, 5], 8), -1);
});

test("列カード：一番近い列に並び、6枚目と一番小さいカードは列を引き取る", () => {
  const rows = [[10], [20, 21, 22, 23, 24], [40], [50]];
  assert.deepEqual(place(rows, 12), { rows: [[10, 12], rows[1], [40], [50]], row: 0, took: 0 });
  const r6 = place(rows, 30);
  assert.equal(r6.row, 1);
  assert.equal(r6.took, 3 + 1 + 5 + 1 + 1);
  assert.deepEqual(r6.rows[1], [30]);
  const low = place(rows, 3);
  assert.equal(low.row, 0);
  assert.equal(low.took, penaltyOf(10));
  assert.equal(penaltyOf(55), 7);
});

test("回転ずし：組み合わせと巻きずし・プリンの点", () => {
  assert.deepEqual(dishPoints([["ebi", "ebi", "ikura", "ikura", "ikura"], ["maki3", "tamago"], ["maki2", "salmon"]]), [15, 1 + 6, 2 + 3]);
  assert.deepEqual(puddingPoints([3, 1, 0]), [6, 0, -6]);
  assert.deepEqual(puddingPoints([2, 1]), [6, 0]);
});

test("洞くつ探検：同じわなが2回出たら、中の人は宝石をなくして次の探検へ", () => {
  let s = cave.createInitialState({}, 7, 3, ["あ", "い", "う"]) as CaveState;
  let guard = 0;
  while (s.expedition === 0 && guard++ < 60) {
    for (const p of [0, 1, 2]) {
      if (!s.inCave[p] || s.picks[p] !== null || s.expedition !== 0) continue;
      const r = cave.applyAction(s, { type: "choose", go: true, expedition: s.expedition, step: s.at }, p);
      assert.isTrue(r.ok);
      if (r.ok) s = r.state;
    }
  }
  assert.equal(s.expedition, 1);
  assert.oneOf(s.last?.end, ["trap", "deck"]);
  if (s.last?.end === "trap") assert.deepEqual(s.bank, [0, 0, 0]);
});
