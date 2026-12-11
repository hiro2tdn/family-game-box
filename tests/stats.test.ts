/**
 * 遊ばれた回数の決まりごと（src/shared/stats.ts）のテスト
 */
import assert from "node:assert/strict";
import { byPlays, byPopularity, playId, validFinish, validLike, validPlay, type GameStats } from "../src/shared/stats";
import { test } from "vitest";

const g = (game: string, plays: number, finished: number): GameStats => ({ game, plays, finished, liked: false });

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

test("いいねの知らせはゲームと true（つけた）・false（外した）だけ", () => {
  assert.deepEqual(validLike({ game: "reversi", liked: true }), { game: "reversi", liked: true });
  assert.deepEqual(validLike({ game: "reversi", liked: false }), { game: "reversi", liked: false });
  assert.equal(validLike({ game: "reversi", liked: 1 }), null);
  assert.equal(validLike({ game: "reversi", liked: "true" }), null);
  assert.equal(validLike({ liked: true }), null);
});

test("人気の順：遊ばれた回数の多い順、同じなら最後まで遊んだ回数の多い順", () => {
  const order = byPopularity([g("a", 3, 1), g("b", 5, 1), g("c", 3, 2)]).map((x) => x.game);
  assert.deepEqual(order, ["b", "c", "a"]);
});


test("ゲーム選択の種類の中の順：遊ばれた回数の多い順、同じなら名前の順", () => {
  const games = [
    { id: "a", name: "ことば" },
    { id: "b", name: "あいうえお" },
    { id: "c", name: "さかな" },
    { id: "d", name: "かるた" },
  ];
  const plays: Record<string, number> = { c: 5, a: 2 };
  const order = byPlays(games, (id) => plays[id] ?? 0).map((x) => x.id);
  assert.deepEqual(order, ["c", "a", "b", "d"]);
});

test("ゲーム選択の種類の中の順：いいねのあるゲームが上（その中も、ほかも遊ばれた回数の順）", () => {
  const games = [
    { id: "a", name: "ことば" },
    { id: "b", name: "あいうえお" },
    { id: "c", name: "さかな" },
    { id: "d", name: "かるた" },
  ];
  const plays: Record<string, number> = { c: 5, a: 2 };
  const liked = new Set(["d", "b"]);
  const order = byPlays(games, (id) => plays[id] ?? 0, (id) => liked.has(id)).map((x) => x.id);
  assert.deepEqual(order, ["b", "d", "c", "a"]);
});
