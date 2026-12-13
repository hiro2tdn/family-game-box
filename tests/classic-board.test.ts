import assert from "node:assert/strict";
import { test } from "vitest";
import { rules as mancala, pitOf, sow, storeOf, storesOf, SEEDS, PITS } from "../src/games/mancala/rules";
import { rules as nim } from "../src/games/nim/rules";
import { puzzleOf, slideTo, solved } from "../src/games/slide/rules";

const kalah = () => mancala.createInitialState({}, 1, 2, ["a", "b"]);

test("カラハ：最初は穴6つに4個ずつ、倉は0", () => {
  const s = kalah();
  assert.deepEqual(storesOf(s), [0, 0]);
  for (const p of [0, 1]) for (let i = 0; i < PITS; i++) assert.equal(s.cells[pitOf(p, i)], SEEDS);
});

test("カラハ：最後のたねが自分の倉に入ったらもう1回", () => {
  const s = sow(kalah(), 0, 2); // 4個：穴3,4,5 と倉
  assert.equal(s.cells[storeOf(0)], 1);
  assert.equal(s.turn, 0);
  assert.ok(s.last?.again);
});

test("カラハ：相手の倉は飛ばす", () => {
  const s = kalah();
  s.cells[pitOf(0, 5)] = 9; // 倉、相手の穴6つ、（相手の倉を飛ばして）自分の穴0,1
  const r = sow(s, 0, 5);
  assert.equal(r.cells[storeOf(1)], 0);
  assert.equal(r.cells[storeOf(0)], 1);
  assert.equal(r.cells[pitOf(0, 0)], SEEDS + 1);
  assert.equal(r.cells[pitOf(0, 1)], SEEDS + 1);
});

test("カラハ：自分の空の穴に入ったら、向かいの穴と一緒に倉へ", () => {
  const s = kalah();
  s.cells[pitOf(0, 0)] = 1;
  s.cells[pitOf(0, 1)] = 0;
  const r = sow(s, 0, 0);
  // 穴1 の向かいは相手の穴4
  assert.equal(r.cells[pitOf(1, PITS - 1 - 1)], 0);
  assert.equal(r.cells[pitOf(0, 1)], 0);
  assert.equal(r.cells[storeOf(0)], SEEDS + 1);
  assert.equal(r.last?.captured, SEEDS + 1);
  assert.equal(r.turn, 1);
});

test("カラハ：片方の穴が全部空になったら、残りはそれぞれの倉へ", () => {
  const s = kalah();
  for (let i = 0; i < PITS; i++) s.cells[pitOf(0, i)] = 0;
  s.cells[pitOf(0, 5)] = 1;
  const r = sow(s, 0, 5);
  assert.ok(r.over);
  assert.deepEqual(storesOf(r), [1, SEEDS * PITS]);
  assert.equal(mancala.getResult(r)?.winner, 1);
});

test("ニム：最後の1個を取った人の勝ち", () => {
  let s = nim.createInitialState({}, 3, 2, ["a", "b"]);
  s = { ...s, piles: [0, 0, 2, 0] };
  const r = nim.applyAction(s, { type: "take", pile: 2, n: 2 }, s.turn);
  assert.ok(r.ok);
  if (r.ok) assert.equal(nim.getResult(r.state)?.winner, s.turn);
});

test("15パズル：同じ行・列の札をまとめてすべらせる", () => {
  const done = Array.from({ length: 16 }, (_, i) => (i + 1) % 16); // あきは右下（15番）
  assert.ok(solved(done));
  assert.equal(slideTo(done, 15), null);
  assert.equal(slideTo(done, 10), null, "ななめは動かない");
  const row = slideTo(done, 12)!;
  assert.deepEqual(row.slice(12), [0, 13, 14, 15]);
  const col = slideTo(done, 3)!;
  assert.deepEqual([col[3], col[7], col[11], col[15]], [0, 4, 8, 12]);
  for (let seed = 1; seed < 30; seed++) {
    const b = puzzleOf(seed);
    assert.equal(b.length, 16);
    assert.ok(!solved(b));
  }
});
