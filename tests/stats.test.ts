/**
 * 遊ばれた回数と評価の決まりごと（src/shared/stats.ts）のテスト
 */
import assert from "node:assert/strict";
import { byPopularity, cleanComment, COMMENT_MAX, feedbackOrder, playId, validFinish, validPlay, validRate, type GameStats } from "../src/shared/stats";
import { done, test } from "./harness";

const g = (game: string, plays: number, finished: number, good: number, ok: number, bad: number): GameStats => ({ game, plays, finished, good, ok, bad });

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
  assert.equal(validRate({ id: "1-2", game: "pig", voter: 0, rating: "great" }), null);
  assert.deepEqual(validRate({ id: "1-2", game: "pig", voter: 1, rating: "ok" }), { id: "1-2", game: "pig", voter: 1, rating: "ok" });
  assert.deepEqual(validRate({ id: "1-2", game: "pig", voter: 1, rating: "bad", comment: "  むずかしい \u0007 " }), {
    id: "1-2", game: "pig", voter: 1, rating: "bad", comment: "むずかしい",
  });
  // 空白だけのひとことは付けない
  assert.equal(validRate({ id: "1-2", game: "pig", voter: 1, rating: "bad", comment: "   " })?.comment, undefined);
});

test("ひとことは長すぎたら切る", () => {
  assert.equal([...cleanComment("あ".repeat(COMMENT_MAX + 50))].length, COMMENT_MAX);
  assert.equal(cleanComment("1行目\n2行目"), "1行目\n2行目");
});

test("人気の順：遊ばれた回数の多い順、同じならたのしかったの多い順", () => {
  const order = byPopularity([g("a", 3, 3, 0, 0, 0), g("b", 5, 1, 0, 0, 0), g("c", 3, 2, 2, 0, 0)]).map((x) => x.game);
  assert.deepEqual(order, ["b", "c", "a"]);
});

test("開発用：いまいちの割合の高い順", () => {
  const list = feedbackOrder([g("a", 10, 10, 9, 0, 1), g("b", 4, 1, 0, 1, 1), g("c", 2, 2, 0, 0, 0), g("d", 3, 3, 1, 0, 2)]);
  assert.deepEqual(list.map((x) => x.game), ["d", "b", "a", "c"]);
  const b = list.find((x) => x.game === "b")!;
  assert.equal(b.votes, 2);
  assert.equal(b.badRate, 0.5);
  assert.equal(b.quitRate, 0.75);
  assert.equal(list.find((x) => x.game === "c")!.badRate, 0);
});

done();
