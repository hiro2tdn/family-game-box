import assert from "node:assert/strict";
import { test } from "vitest";
import { dropPairs, JOKER, rules as baba } from "../src/games/babanuki/rules";
import { rules as jack, totalOf } from "../src/games/blackjack/rules";
import { handOf, nameOf, rules as chin, strengthOf } from "../src/games/chinchiro/rules";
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

test("ブラックジャック：1 は 11 か 1", () => {
  assert.equal(totalOf([c(0, 1), c(1, 13)]), 21);
  assert.equal(totalOf([c(0, 1), c(1, 9), c(2, 5)]), 15);
  assert.equal(totalOf([c(0, 1), c(1, 1)]), 12);
});

test("ブラックジャック：みんな止めたらディーラーは17以上まで引いて勝負", () => {
  let s = jack.createInitialState({}, 7, 2, ["a", "b"]);
  for (const p of [0, 1]) if (!s.stood[p]) {
    const r = jack.applyAction(s, { type: "stand" }, p);
    assert.ok(r.ok);
    if (r.ok) s = r.state;
  }
  assert.ok(s.shown);
  assert.ok(totalOf(s.dealer) >= 17);
  assert.ok(s.outcomes.every((o) => o !== null));
});

test("チンチロリン：役の強さ", () => {
  const order = [[1, 1, 1], [6, 6, 6], [2, 2, 2], [4, 5, 6], [3, 3, 6], [2, 5, 5], [3, 3, 1], [1, 3, 5], [1, 2, 3]].map(handOf);
  assert.deepEqual(order.map(nameOf), ["ピンゾロ", "6のゾロ目", "2のゾロ目", "シゴロ", "6の目", "2の目", "1の目", "目なし", "ヒフミ"]);
  for (let i = 1; i < order.length; i++) assert.ok(strengthOf(order[i - 1]) > strengthOf(order[i]));
});

test("チンチロリン：親が2周したら終わり、点の合計は変わらない", () => {
  let s = chin.createInitialState({}, 3, 3, []);
  let n = 0;
  while (!s.over && n++ < 500) {
    const r = chin.applyAction(s, { type: "roll" }, s.turn);
    assert.ok(r.ok);
    if (r.ok) s = r.state;
  }
  assert.ok(s.over);
  assert.equal(s.round, 6);
  assert.equal(s.points.reduce((a, b) => a + b), 60);
});
