/**
 * 遊ばれた回数の決まりごと（src/shared/stats.ts）のテスト
 */
import assert from "node:assert/strict";
import { byPopularity, playId, validFinish, validPlay, type GameStats } from "../src/shared/stats";
import { done, test } from "./harness";

const g = (game: string, plays: number, finished: number): GameStats => ({ game, plays, finished });

test("1回のゲームの id は部屋コードとシードから決まる", () => {
  assert.equal(playId("1234", 99), "1234-99");
  assert.ok(validFinish({ id: playId("1234", 2147483646) }));
});

test("知らせの中身をたしかめる", () => {
  assert.deepEqual(validPlay({ id: "1234-5", game: "reversi", humans: 2, cpus: 0 }), { id: "1234-5", game: "reversi", humans: 2, cpus: 0 });
  assert.equal(validPlay({ id: "1234-5", game: "Reversi!", humans: 2, cpus: 0 }), null);
  assert.equal(validPlay({ id: "1234-5", game: "reversi", humans: -1, cpus: 0 }), null);
  assert.equal(validPlay(null), null);
  assert.equal(validFinish({ id: "../x" }), null);
});

test("人気の順：遊ばれた回数の多い順、同じなら最後まで遊んだ回数の多い順", () => {
  const order = byPopularity([g("a", 3, 1), g("b", 5, 1), g("c", 3, 2)]).map((x) => x.game);
  assert.deepEqual(order, ["b", "c", "a"]);
});

done();
