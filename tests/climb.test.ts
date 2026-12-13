/**
 * 大富豪（climb）：強さの順・ジョーカー・8切り・革命・上がりと回の進み方・カード交換
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { beats, FIRST_CARD, JOKER, rules, type ClimbState } from "../src/games/climb/rules";

// カード番号 = マーク × 13 + (数 - 1)。ジョーカーは 52
const c = (suit: number, rank: number) => suit * 13 + rank - 1;
const base = (hands: number[][], extra: Partial<ClimbState> = {}): ClimbState => ({
  ...rules.createInitialState({}, 1, hands.length, []),
  hands,
  turn: 0,
  swaps: [],
  ...extra,
});
const play = (s: ClimbState, p: number, ids: number[]) => {
  const r = rules.applyAction(s, { type: "play", ids }, p);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};
const pass = (s: ClimbState, p: number) => {
  const r = rules.applyAction(s, { type: "pass" }, p);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};

test("強さは 3 < … < 13 < 1 < 2 < ジョーカー。革命中は逆（ジョーカーはいつも一番）", () => {
  assert.ok(beats(4, 3, false));
  assert.ok(beats(1, 13, false));
  assert.ok(beats(2, 1, false));
  assert.ok(beats(0, 2, false));
  assert.ok(!beats(2, 0, false));
  assert.ok(beats(3, 2, true));
  assert.ok(!beats(2, 3, true));
  assert.ok(beats(0, 3, true));
});

test("全部配り、1回目は★の3を持つ人から", () => {
  for (const n of [3, 4]) {
    const s = rules.createInitialState({}, 7, n, []);
    assert.equal(s.hands.flat().length, 53);
    assert.ok(s.hands.flat().includes(JOKER));
    assert.ok(s.hands[s.turn].includes(FIRST_CARD));
  }
});

test("同じ枚数で強い数だけ出せる。ジョーカーは足りない数の代わりになる", () => {
  const s = play(base([[c(0, 5), c(1, 5), c(0, 9)], [c(0, 6), JOKER, c(1, 4)], [c(0, 7), c(1, 7), c(2, 7)]]), 0, [c(0, 5), c(1, 5)]);
  assert.equal(rules.applyAction(s, { type: "play", ids: [c(1, 4), JOKER] }, 1).ok, false, "4 は 5 より弱い");
  assert.equal(rules.applyAction(s, { type: "play", ids: [c(0, 6)] }, 1).ok, false, "枚数がちがう");
  const t = play(s, 1, [c(0, 6), JOKER]);
  assert.equal(t.top?.rank, 6);
});

test("8切り：8を出すと場が流れて、出した人がもう一度出す", () => {
  const s = play(base([[c(0, 8), c(0, 3)], [c(0, 9)], [c(0, 10)]]), 0, [c(0, 8)]);
  assert.equal(s.top, null);
  assert.equal(s.turn, 0);
});

test("革命：4枚出すと強さが逆になり、もう一度で元に戻る", () => {
  const four = [0, 1, 2, 3].map((k) => c(k, 10));
  let s = play(base([[...four, c(0, 3)], [c(0, 4), c(0, 2)], [c(0, 5)]]), 0, four);
  assert.ok(s.revolution);
  s = pass(pass(s, 1), 2);
  assert.equal(s.turn, 0);
  s = play(s, 0, [c(0, 3)]);
  assert.equal(rules.applyAction(s, { type: "play", ids: [c(0, 4)] }, 1).ok, false, "革命中は 4 は 3 より弱い");
  assert.equal(rules.applyAction(s, { type: "play", ids: [c(0, 2)] }, 1).ok, false, "革命中は 2 も 3 より弱い");
});

test("みんながパスしたら場が流れる。上がった人が最後に出していたら、その次の人から", () => {
  let s = play(base([[c(0, 2)], [c(0, 4), c(1, 4)], [c(0, 5), c(1, 5)]]), 0, [c(0, 2)]);
  assert.deepEqual(s.finished, [0]);
  assert.equal(s.turn, 1);
  s = pass(pass(s, 1), 2);
  assert.equal(s.top, null);
  assert.equal(s.turn, 1);
});

test("残りが1人になったら次の回。大貧民が強いカード2枚、大富豪が弱いカード2枚を渡し、大貧民から始める", () => {
  let s = base([[c(0, 2)], [c(0, 4), c(1, 4)], [c(0, 5)]]);
  s = play(s, 0, [c(0, 2)]); // 0 が大富豪
  s = pass(pass(s, 1), 2);
  s = play(s, 1, [c(0, 4)]);
  s = play(s, 2, [c(0, 5)]); // 2 が平民、1 が大貧民
  assert.equal(s.round, 1);
  assert.deepEqual(s.points, [2, 0, 1]);
  assert.equal(s.turn, 1);
  assert.equal(s.hands.flat().length, 53);
  const up = s.swaps.find((w) => w.from === 1 && w.to === 0)!;
  const down = s.swaps.find((w) => w.from === 0 && w.to === 1)!;
  assert.equal(up.ids.length, 2);
  assert.equal(down.ids.length, 2);
  assert.ok(up.ids.every((id) => s.hands[0].includes(id)));
  assert.ok(down.ids.every((id) => s.hands[1].includes(id)));
});

test("3回終わったら、点の合計で順位が決まる", () => {
  let s = base([[c(0, 2)], [c(0, 4)], [c(0, 5)]], { round: 2, points: [1, 4, 1] });
  s = play(s, 0, [c(0, 2)]);
  s = pass(pass(s, 1), 2);
  s = play(s, 1, [c(0, 4)]);
  assert.ok(s.over);
  assert.deepEqual(s.points, [3, 5, 1]);
  assert.equal(rules.getResult(s)?.winner, 1);
});
