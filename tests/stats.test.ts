/**
 * いいねの決まりごと（src/shared/stats.ts）のテスト
 */
import assert from "node:assert/strict";
import { validLike } from "../src/shared/stats";
import { test } from "vitest";

test("いいねの知らせはゲームと true（つけた）・false（外した）だけ", () => {
  assert.deepEqual(validLike({ game: "reversi", liked: true }), { game: "reversi", liked: true });
  assert.deepEqual(validLike({ game: "reversi", liked: false }), { game: "reversi", liked: false });
  assert.equal(validLike({ game: "reversi", liked: 1 }), null);
  assert.equal(validLike({ game: "reversi", liked: "true" }), null);
  assert.equal(validLike({ liked: true }), null);
});
