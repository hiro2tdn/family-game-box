import assert from "node:assert/strict";
import { test } from "vitest";
import { dropPairs, JOKER, rules as baba } from "../src/games/babanuki/rules";
import { PENALTY, playable, rules as page } from "../src/games/pageone/rules";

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

test("ページワン：親と同じマークがあれば、それしか出せない。なければ引く", () => {
  const s0 = page.createInitialState({}, 1, 2, ["a", "b"]);
  const s = { ...s0, hands: [[c(0, 4), c(1, 9)], [c(0, 2), c(2, 7), c(2, 8)]], table: [], turn: 0 };
  const r = page.applyAction(s, { type: "play", id: c(0, 4), call: true }, 0);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(playable(r.state, 1), [c(0, 2)]);
  assert.equal(page.applyAction(r.state, { type: "draw" }, 1).ok, false, "出せるときは引けない");
  // ★の4より ★の2 は弱いので、親が続ける
  const r2 = page.applyAction(r.state, { type: "play", id: c(0, 2) }, 1);
  assert.ok(r2.ok);
  if (r2.ok) assert.equal(r2.state.turn, 0);
});

test("ページワン：言わずに残り1枚にしたら5枚引く", () => {
  const s0 = page.createInitialState({}, 1, 2, ["a", "b"]);
  const s = { ...s0, hands: [[c(0, 4), c(1, 9)], [c(0, 2), c(2, 7)]], table: [], turn: 0 };
  const r = page.applyAction(s, { type: "play", id: c(0, 4) }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.state.hands[0].length, 1 + PENALTY);
});
