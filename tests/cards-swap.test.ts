import assert from "node:assert/strict";
import { test } from "vitest";
import { dropPairs, JOKER, rules as baba } from "../src/games/babanuki/rules";

// カードの番号 = マーク * 13 + (数 - 1)
const c = (suit: number, rank: number) => suit * 13 + rank - 1;

test("ババ抜き：同じ数の2枚を捨てる（ジョーカーは残る）", () => {
  assert.deepEqual(dropPairs([c(0, 5), c(1, 5), c(2, 5), JOKER, c(3, 9)]), [c(2, 5), JOKER, c(3, 9)]);
});

test("ババ抜き：前の人から引き、そろえば捨てる。最後のジョーカーの人が負け", () => {
  const s0 = baba.createInitialState({}, 1, 2, ["a", "b"]);
  const s = { ...s0, hands: [[c(0, 3)], [c(1, 3), JOKER]], turn: 0, done: [] };
  const at = s.hands[1].indexOf(c(1, 3));
  const r = baba.applyAction(s, { type: "draw", at }, 0);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.state.hands, [[], [JOKER]]);
  assert.ok(r.state.over);
  const res = baba.getResult(r.state);
  assert.equal(res?.winner, 0);
  assert.match(res?.reason ?? "", /ジョーカー/);
});
