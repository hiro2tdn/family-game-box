/**
 * 七並べ（sevens）のパスと失格、ダウト（cheat）のみんなで答える決まり
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { rules as sevens, idOf, PASSES, type SevensState } from "../src/games/sevens/rules";
import { rules as cheat, actorsOf, type CheatState } from "../src/games/cheat/rules";

const sv = (hands: number[][]): SevensState => ({ ...sevens.createInitialState({}, 1, hands.length, []), hands, turn: 0 });
const svDo = (s: SevensState, p: number, a: Parameters<typeof sevens.applyAction>[1]) => {
  const r = sevens.applyAction(s, a, p);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};

test("七並べ：パスは出せるときも数え、3回まで", () => {
  let s = sv([[idOf(0, 6), idOf(1, 1)], [idOf(0, 1)], [idOf(1, 13)]]);
  for (let k = 0; k < PASSES; k++) {
    s = svDo(s, 0, { type: "pass" });
    s = { ...s, turn: 0 };
  }
  assert.equal(s.passes[0], 0);
  assert.equal(sevens.applyAction(s, { type: "pass" }, 0).ok, false, "出せるのでもうパスできない");
});

test("七並べ：出せずパスも残っていないと失格。手札は場に並び、その隣にも出せる", () => {
  let s: SevensState = { ...sv([[idOf(0, 4)], [idOf(0, 3), idOf(2, 2)], [idOf(3, 1), idOf(3, 2)]]), passes: [0, 3, 3] };
  s = svDo(s, 0, { type: "pass" });
  assert.deepEqual(s.out, [0]);
  assert.ok(s.table[idOf(0, 4)]);
  assert.equal(s.turn, 1);
  s = svDo(s, 1, { type: "play", id: idOf(0, 3) }); // 並べた 4 の隣
  assert.ok(s.table[idOf(0, 3)]);
});

test("七並べ：残りが1人になったら終わり。順位は上がった順、残った人、失格", () => {
  let s: SevensState = { ...sv([[idOf(0, 6)], [idOf(0, 1)], [idOf(1, 1)]]), passes: [3, 0, 3] };
  s = svDo(s, 0, { type: "play", id: idOf(0, 6) });
  assert.deepEqual(s.done, [0]);
  s = svDo(s, 1, { type: "pass" }); // 失格
  assert.ok(s.over);
  const r = sevens.getResult(s)!;
  assert.equal(r.winner, 0);
  assert.match(r.details![1], /^2位/);
  assert.match(r.details![2], /失格/);
});

const ch = (hands: number[][]): CheatState => ({ ...cheat.createInitialState({}, 1, hands.length, []), hands, turn: 0 });
const chDo = (s: CheatState, p: number, a: Parameters<typeof cheat.applyAction>[1]) => {
  const r = cheat.applyAction(s, a, p);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};
// 1〜13 のカード番号 = マーク × 13 + (数 - 1)

test("ダウト：出した人以外のみんなが答える。ダウトが当たれば出した人が引き取り、次は出した人の次の席", () => {
  let s = chDo(ch([[1, 2], [3], [4], [5]]), 0, { type: "play", ids: [1] }); // 「1」と言って 2 を出す（うそ）
  assert.deepEqual(actorsOf(s), [1, 2, 3]);
  assert.equal(cheat.applyAction(s, { type: "pass" }, 0).ok, false, "出した人は答えない");
  s = chDo(s, 3, { type: "doubt" });
  s = chDo(s, 1, { type: "pass" });
  assert.deepEqual(actorsOf(s), [2]);
  s = chDo(s, 2, { type: "doubt" });
  assert.equal(s.last?.caller, 2, "出した人の次の席に近い人");
  assert.ok(s.last?.lie);
  assert.deepEqual([...s.hands[0]].sort((a, b) => a - b), [1, 2]);
  assert.equal(s.want, 2);
  assert.equal(s.turn, 1);
});

test("ダウト：本当ならダウトと言った人が引き取る。みんなパスなら場に残る", () => {
  let s = chDo(ch([[0, 14], [3], [4]]), 0, { type: "play", ids: [0] }); // 本当の 1
  s = chDo(chDo(s, 1, { type: "doubt" }), 2, { type: "pass" });
  assert.deepEqual(s.hands[1], [3, 0]);
  s = chDo(s, 1, { type: "play", ids: [3] }); // 「2」と言って 4 を出す
  s = chDo(chDo(s, 2, { type: "pass" }), 0, { type: "pass" });
  assert.equal(s.last?.caller, -1);
  assert.deepEqual(s.pile, [3]);
});
