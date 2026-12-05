import assert from "node:assert/strict";
import { cpuAction } from "../src/games/connect/cpu";
import { applyAction, COLS, createInitialState, getResult, getTurn, ROWS, type ConnectState } from "../src/games/connect/engine";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): ConnectState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}
const drop = (col: number) => ({ type: "drop" as const, col });

test("こまは下から積もる。番は順にまわる", () => {
  let s = createInitialState(3, []);
  s = ok(applyAction(s, drop(2), 0));
  assert.equal(s.cells[ROWS - 1][2], 0);
  s = ok(applyAction(s, drop(2), 1));
  assert.equal(s.cells[ROWS - 2][2], 1);
  assert.equal(s.turn, 2);
  assert.equal(applyAction(s, drop(2), 0).ok, false, "番でない");
  assert.equal(applyAction(s, drop(COLS), 2).ok, false, "ない列");
});

test("いっぱいの列には落とせない", () => {
  let s = createInitialState(4, []);
  // 4人が順に積むと、たてに4つはならばない
  for (let i = 0; i < ROWS; i++) s = ok(applyAction(s, drop(0), s.turn));
  assert.equal(applyAction(s, drop(0), s.turn).ok, false);
});

test("よこ・たて・ななめに4つで勝ち", () => {
  // よこ：席0が下の段に 0,1,2,3（席1はその上に）
  let s = createInitialState(2, []);
  for (const c of [0, 1, 2]) {
    s = ok(applyAction(s, drop(c), 0));
    s = ok(applyAction(s, drop(c), 1));
  }
  s = ok(applyAction(s, drop(3), 0));
  assert.equal(getResult(s)?.winner, 0);
  assert.equal(s.end?.line.length, 4);
  assert.equal(getTurn(s), -1);
  // たて
  let t = createInitialState(2, []);
  for (let i = 0; i < 3; i++) {
    t = ok(applyAction(t, drop(5), 0));
    t = ok(applyAction(t, drop(6), 1));
  }
  t = ok(applyAction(t, drop(5), 0));
  assert.equal(getResult(t)?.winner, 0);
  // ななめ（右上がり）
  const u = createInitialState(2, []);
  u.cells[ROWS - 1][1] = 1;
  u.cells[ROWS - 1][2] = 1;
  u.cells[ROWS - 2][2] = 1;
  u.cells[ROWS - 1][3] = 1;
  u.cells[ROWS - 2][3] = 1;
  u.cells[ROWS - 3][3] = 1;
  u.cells[ROWS - 1][0] = 0;
  u.cells[ROWS - 2][1] = 0;
  u.cells[ROWS - 3][2] = 0;
  const w = ok(applyAction(u, drop(3), 0));
  assert.equal(getResult(w)?.winner, 0);
});

test("CPU：勝てる列があれば勝つ。ほかの人の勝ちはふさぐ", () => {
  const s = createInitialState(3, []);
  for (const c of [0, 1, 2]) s.cells[ROWS - 1][c] = 1;
  // 席1が3つ。席0の CPU はふさぐ
  for (let seed = 0; seed < 5; seed++) assert.deepEqual(cpuAction(s, 0, seed), drop(3));
  s.turn = 1;
  for (let seed = 0; seed < 5; seed++) assert.deepEqual(cpuAction(s, 1, seed), drop(3), "自分なら勝つ");
});

test("CPU どうしで最後まで遊べる（2〜4人）。同じシードなら同じ", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 0; seed < 6; seed++) {
      let s = createInitialState(n, []);
      let k = 0;
      while (getTurn(s) >= 0) {
        const t = getTurn(s);
        s = ok(applyAction(s, cpuAction(s, t, mixSeed(seed, k++)), t));
        assert.ok(k <= COLS * ROWS);
      }
      assert.ok(getResult(s));
    }
  }
  const s = createInitialState(4, []);
  assert.deepEqual(cpuAction(s, 0, 9), cpuAction(s, 0, 9));
});

done();
