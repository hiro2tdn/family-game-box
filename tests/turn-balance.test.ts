/**
 * 先の番・後の番の有利不利をへらす決まり（docs/games/*.md）を確かめる
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { rules as walls, WALLS, WALLS_DUO } from "../src/games/walls/rules";

test("後の番の人ほど壁が多い", () => {
  assert.deepEqual(walls.createInitialState({}, 1, 2, []).wallsLeft, WALLS_DUO);
  assert.deepEqual(walls.createInitialState({}, 1, 3, []).wallsLeft, [WALLS, WALLS, WALLS]);
});
