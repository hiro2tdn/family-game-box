import assert from "node:assert/strict";
import { test } from "vitest";
import { countFace, higher, minCount, rules, type UsoState } from "../src/games/usodice/rules";

test("ライアーズダイス：1 はどの目にも数える（1 の宣言は 1 だけ）", () => {
  assert.equal(countFace([1, 4, 4, 2, 1], 4), 4);
  assert.equal(countFace([1, 4, 4, 2, 1], 1), 2);
});

test("ライアーズダイス：宣言の大きさ。1 は2倍の重み。最初の宣言は 1 にできない", () => {
  assert.equal(higher({ count: 1, face: 1 }, null), false);
  assert.equal(higher({ count: 1, face: 2 }, null), true);
  assert.equal(higher({ count: 3, face: 5 }, { count: 3, face: 4 }), true);
  assert.equal(higher({ count: 3, face: 3 }, { count: 3, face: 4 }), false);
  assert.equal(higher({ count: 3, face: 1 }, { count: 5, face: 4 }), true, "5の半分の切り上げは3");
  assert.equal(higher({ count: 2, face: 1 }, { count: 5, face: 4 }), false);
  assert.equal(higher({ count: 7, face: 2 }, { count: 3, face: 1 }), true, "3の2倍＋1");
  assert.equal(higher({ count: 6, face: 6 }, { count: 3, face: 1 }), false);
  assert.equal(minCount(1, { count: 5, face: 4 }), 3);
  assert.equal(minCount(2, { count: 3, face: 1 }), 7);
});

test("ライアーズダイス：「うそ！」で 1 もふくめて数える", () => {
  const s0 = rules.createInitialState({}, 1, 2, ["a", "b"]);
  assert.deepEqual(s0.counts, [5, 5]);
  const s: UsoState = { ...s0, dice: [[1, 1, 3, 3, 6], [4, 4, 1, 2, 5]], bid: { count: 5, face: 4, seat: 0 }, turn: 1 };
  const r = rules.applyAction(s, { type: "call" }, 1);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.state.last?.actual, 5);
  assert.equal(r.state.last?.loser, 1, "本当に5個あるので、うそ！と言った人のサイコロがへる");
});
