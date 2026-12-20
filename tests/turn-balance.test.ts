/**
 * 先の番・後の番の有利不利をへらす決まり（docs/games/*.md）を確かめる
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { rules as hex, N as HEX_N } from "../src/games/hex/rules";
import { rules as ultimate, FIRST_BAN, movesOf as ultMoves } from "../src/games/ultimate/rules";
import { rules as walls, WALLS, WALLS_DUO } from "../src/games/walls/rules";

test("hex：入れかえルール。後の人は最初の石を、折り返した場所の自分の石にできる", () => {
  const s = hex.createInitialState({}, 1, 2, []);
  const center = (HEX_N >> 1) * HEX_N + (HEX_N >> 1);
  assert.equal(hex.applyAction(s, { type: "swap" }, 1).ok, false);
  const r = hex.applyAction(s, { type: "put", at: 1 }, 0);
  assert.ok(r.ok);
  if (!r.ok) return;
  const sw = hex.applyAction(r.state, { type: "swap" }, 1);
  assert.ok(sw.ok);
  if (!sw.ok) return;
  assert.equal(sw.state.board[1], -1);
  assert.equal(sw.state.board[HEX_N], 1, "(0,1) が (1,0) に折り返される");
  assert.equal(sw.state.turn, 0);
  assert.equal(hex.applyAction(sw.state, { type: "swap" }, 0).ok, false, "入れかえは1回だけ");
  assert.ok(hex.applyAction(sw.state, { type: "put", at: center }, 0).ok);
});

test("ultimate：最初の1手は真ん中の小さな盤に打てない", () => {
  const s = ultimate.createInitialState({}, 1, 2, []);
  assert.ok(ultMoves(s).every((m) => m.board !== FIRST_BAN));
  assert.equal(ultimate.applyAction(s, { type: "put", board: FIRST_BAN, cell: 0 }, 0).ok, false);
});

test("後の番の人ほど壁が多い", () => {
  assert.deepEqual(walls.createInitialState({}, 1, 2, []).wallsLeft, WALLS_DUO);
  assert.deepEqual(walls.createInitialState({}, 1, 3, []).wallsLeft, [WALLS, WALLS, WALLS]);
});
