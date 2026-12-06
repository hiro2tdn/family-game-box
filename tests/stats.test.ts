/**
 * 遊ばれた回数の決まりごと（src/shared/stats.ts）のテスト
 */
import assert from "node:assert/strict";
import { byPopularity, playId, validFinish, validPlay, validRate, type GameStats } from "../src/shared/stats";
import { test } from "vitest";

const g = (game: string, plays: number, finished: number): GameStats => ({ game, plays, finished, good: 0, bad: 0 });

test("1回のゲームの id は部屋コードとシードから決まる", () => {
  assert.equal(playId("1234", 99), "1234-99");
  assert.ok(validFinish({ id: playId("1234", 2147483646) }));
});

test("知らせの中身を確かめる", () => {
  assert.deepEqual(validPlay({ id: "1234-5", game: "reversi", humans: 2, cpus: 0 }), { id: "1234-5", game: "reversi", humans: 2, cpus: 0 });
  assert.equal(validPlay({ id: "1234-5", game: "Reversi!", humans: 2, cpus: 0 }), null);
  assert.equal(validPlay({ id: "1234-5", game: "reversi", humans: -1, cpus: 0 }), null);
  assert.equal(validPlay(null), null);
  assert.equal(validFinish({ id: "../x" }), null);
});

test("評価の知らせは 1（高評価）・-1（低評価）・0（取り消し）だけ", () => {
  assert.deepEqual(validRate({ id: "1234-5", game: "reversi", rating: 1 }), { id: "1234-5", game: "reversi", rating: 1 });
  assert.ok(validRate({ id: "1234-5", game: "reversi", rating: -1 }));
  assert.ok(validRate({ id: "1234-5", game: "reversi", rating: 0 }));
  assert.equal(validRate({ id: "1234-5", game: "reversi", rating: 2 }), null);
  assert.equal(validRate({ id: "1234-5", game: "reversi", rating: "1" }), null);
  assert.equal(validRate({ id: "1234-5", rating: 1 }), null);
});

test("人気の順：遊ばれた回数の多い順、同じなら最後まで遊んだ回数の多い順", () => {
  const order = byPopularity([g("a", 3, 1), g("b", 5, 1), g("c", 3, 2)]).map((x) => x.game);
  assert.deepEqual(order, ["b", "c", "a"]);
});

