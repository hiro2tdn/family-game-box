/**
 * 先の番・後の番の有利不利をへらす決まり（docs/games/*.md）を確かめる
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { applyAction as connectApply, createInitialState as connectInit } from "../src/games/connect/engine";
import { rules as dicewar, LATE_BONUS } from "../src/games/dicewar/rules";
import { rules as hex, N as HEX_N } from "../src/games/hex/rules";
import { rules as mancala, storesOf, HEAD_START as MANCALA_HEAD } from "../src/games/mancala/rules";
import { rules as neighbors, choicesOf, HEAD_START as NEIGHBORS_HEAD } from "../src/games/neighbors/rules";
import { scoresOf } from "../src/games/paint/engine";
import { rules as paint } from "../src/games/paint/rules";
import { rules as pig, HEAD_START as PIG_HEAD } from "../src/games/pig/rules";
import { createInitialState as sugorokuInit, HEAD_START as SUGOROKU_HEAD } from "../src/games/sugoroku/engine";
import { rules as ultimate, FIRST_BAN, movesOf as ultMoves } from "../src/games/ultimate/rules";
import { rules as vector, isOver as vectorOver } from "../src/games/vector/rules";
import { rules as walls, WALLS, WALLS_DUO } from "../src/games/walls/rules";

test("connect：最初の1個だけ真ん中の列に落とせない", () => {
  const s = connectInit(2, []);
  assert.equal(connectApply(s, { type: "drop", col: 3 }, 0).ok, false);
  const r = connectApply(s, { type: "drop", col: 2 }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.ok(connectApply(r.state, { type: "drop", col: 3 }, 1).ok, "2個目からは真ん中もよい");
});

test("hex：最初の石は外側のマスだけ", () => {
  const s = hex.createInitialState({}, 1, 2, []);
  const center = (HEX_N >> 1) * HEX_N + (HEX_N >> 1);
  assert.equal(hex.applyAction(s, { type: "put", at: center }, 0).ok, false);
  const r = hex.applyAction(s, { type: "put", at: 0 }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.ok(hex.applyAction(r.state, { type: "put", at: center }, 1).ok);
});

test("ultimate：最初の1手は真ん中の小さな盤に打てない", () => {
  const s = ultimate.createInitialState({}, 1, 2, []);
  assert.ok(ultMoves(s).every((m) => m.board !== FIRST_BAN));
  assert.equal(ultimate.applyAction(s, { type: "put", board: FIRST_BAN, cell: 0 }, 0).ok, false);
});

test("後の番の人ほど持ち点・サイコロ・壁が多い", () => {
  for (const n of [2, 3, 4]) {
    assert.deepEqual(pig.createInitialState({}, 1, n, []).totals, Array.from({ length: n }, (_, i) => i * PIG_HEAD));
    assert.deepEqual(neighbors.createInitialState({}, 1, n, []).scores, NEIGHBORS_HEAD[n]);
    assert.deepEqual(storesOf(mancala.createInitialState({}, 1, n, [])), MANCALA_HEAD[n]);
    assert.deepEqual(sugorokuInit({ course: "short" }, 1, n, []).pos, SUGOROKU_HEAD[n]);
    const d = dicewar.createInitialState({}, 1, n, []);
    const total = (p: number) => d.dice.reduce((x, k, i) => x + (d.owner[i] === p ? k : 0), 0);
    for (let p = 1; p < n; p++) assert.ok(total(p) >= total(0) + LATE_BONUS[n][p] - 2, `dicewar ${n}人 席${p}`);
  }
  assert.deepEqual(walls.createInitialState({}, 1, 2, []).wallsLeft, WALLS_DUO);
  assert.deepEqual(walls.createInitialState({}, 1, 3, []).wallsLeft, [WALLS, WALLS, WALLS]);
  const p = paint.createInitialState({ size: "medium" }, 1, 2, []);
  const cells = (seat: number) => p.owner.filter((o) => o === seat).length;
  assert.deepEqual(scoresOf(p), [cells(0), cells(1) + 4]);
});

test("neighbors：最初の人はスタートの隣からしか取れない", () => {
  const s = neighbors.createInitialState({}, 5, 2, []);
  assert.equal(s.values[s.last], 0);
  assert.ok(choicesOf(s).length <= 4 && !choicesOf(s).includes(s.last));
});

test("vector：ゴールした周りは最後の席までやる。車どうしはぶつからない", () => {
  let s = vector.createInitialState({}, 1, 2, []);
  // 席0をゴールの1つ手前に、上向きのいきおいで置く
  s = { ...s, cars: [{ x: 5, y: 1, vx: 0, vy: -1 }, { x: 5, y: 1, vx: 0, vy: -1 }] };
  const a = vector.applyAction(s, { type: "move", ax: 0, ay: 0 }, 0);
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(vectorOver(a.state), false, "席1の番がまだ");
  assert.equal(vector.getTurn(a.state), 1);
  const b = vector.applyAction(a.state, { type: "move", ax: 0, ay: 0 }, 1);
  assert.ok(b.ok);
  if (!b.ok) return;
  assert.equal(b.state.crashed, -1, "同じ点に入ってもぶつからない");
  const r = vector.getResult(b.state);
  assert.deepEqual(r?.winners, [0, 1], "同じスピードなら引き分け");
});
