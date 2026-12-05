import assert from "node:assert/strict";
import { cpuAction } from "../src/games/pairs/cpu";
import { applyAction, createInitialState, FACE_COUNT, getResult, getTurn, GRIDS, scoresOf, type PairsState } from "../src/games/pairs/engine";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): PairsState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}
const flip = (pos: number) => ({ type: "flip" as const, pos });

test("カードは同じ絵が2枚ずつ。シードで並びが決まる", () => {
  for (const size of ["small", "medium", "large"] as const) {
    const s = createInitialState({ size }, 7, 2, []);
    const { cols, rows } = GRIDS[size];
    assert.ok(rows > cols, "縦長");
    assert.equal(s.cards.length, cols * rows);
    const count = new Map<number, number>();
    for (const c of s.cards) count.set(c, (count.get(c) ?? 0) + 1);
    for (const n of count.values()) assert.equal(n, 2);
    assert.ok(Math.max(...s.cards) < FACE_COUNT);
  }
  assert.deepEqual(createInitialState({ size: "medium" }, 3, 2, []).cards, createInitialState({ size: "medium" }, 3, 2, []).cards);
});

test("そろえば取って同じ人がもう一度。そろわなければ表のまま次の人へ、次にめくると伏せる", () => {
  let s = createInitialState({ size: "small" }, 1, 3, []);
  const a = 0;
  const mate = s.cards.findIndex((c, i) => i !== a && c === s.cards[a]);
  const other = s.cards.findIndex((c) => c !== s.cards[a]);
  s = ok(applyAction(s, flip(a), 0));
  assert.equal(applyAction(s, flip(a), 0).ok, false, "同じカードは2回めくれない");
  s = ok(applyAction(s, flip(mate), 0));
  assert.equal(s.owner[a], 0);
  assert.equal(s.owner[mate], 0);
  assert.equal(s.turn, 0);
  assert.deepEqual(s.open, []);
  assert.equal(applyAction(s, flip(a), 0).ok, false, "取ったカードはめくれない");
  const b = s.cards.findIndex((c, i) => s.owner[i] < 0 && c !== s.cards[other] && i !== other);
  s = ok(applyAction(s, flip(other), 0));
  s = ok(applyAction(s, flip(b), 0));
  assert.equal(s.turn, 1);
  assert.deepEqual(s.open, [other, b]);
  assert.equal(s.last?.match, false);
  assert.equal(applyAction(s, flip(b), 0).ok, false, "番でない");
  s = ok(applyAction(s, flip(other), 1));
  assert.deepEqual(s.open, [other], "前の2枚は伏せる");
  assert.deepEqual(scoresOf(s), [1, 0, 0]);
});

test("CPU：覚えている2枚がそろうなら取る。伏せたままの絵は使わない", () => {
  const s = createInitialState({ size: "small" }, 5, 2, []);
  const mate = s.cards.findIndex((c, i) => i !== 0 && c === s.cards[0]);
  s.seen[0] = true;
  s.seen[mate] = true;
  // 覚えている確率があるので、何回か試して取りに行くことがある
  const firsts = new Set(Array.from({ length: 20 }, (_, seed) => cpuAction(s, 0, seed).pos));
  assert.ok(firsts.has(0) || firsts.has(mate));
  // 何も見ていなければ、めくるのはいつも見ていないカード（当然すべて）
  const t = createInitialState({ size: "small" }, 5, 2, []);
  t.open = [3];
  t.seen[3] = true;
  for (let seed = 0; seed < 20; seed++) {
    const p = cpuAction(t, 0, seed).pos;
    assert.notEqual(p, 3);
  }
});

test("CPU どうしで最後まで遊べる（2〜4人）。組の合計はカードの半分", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 0; seed < 5; seed++) {
      let s = createInitialState({ size: "large" }, seed, n, []);
      let k = 0;
      while (getTurn(s) >= 0) {
        const t = getTurn(s);
        s = ok(applyAction(s, cpuAction(s, t, mixSeed(seed, k++)), t));
        assert.ok(k < 2000);
      }
      assert.equal(scoresOf(s).reduce((a, b) => a + b, 0), s.cards.length / 2);
      assert.ok(getResult(s)?.details?.length === n);
    }
  }
});

done();
