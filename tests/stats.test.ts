/**
 * 遊ばれた回数の決まりごと（src/shared/stats.ts）のテスト
 */
import assert from "node:assert/strict";
import { byPlays, byPopularity, playId, validFinish, validPlay, validRate, type GameStats, type Rating } from "../src/shared/stats";
import { test } from "vitest";

const g = (game: string, plays: number, finished: number): GameStats => ({ game, plays, finished, rating: 0 });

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

test("評価の知らせはゲームと 1（高評価）・-1（低評価）・0（取り消し）だけ", () => {
  assert.deepEqual(validRate({ game: "reversi", rating: 1 }), { game: "reversi", rating: 1 });
  assert.ok(validRate({ game: "reversi", rating: -1 }));
  assert.ok(validRate({ game: "reversi", rating: 0 }));
  assert.equal(validRate({ game: "reversi", rating: 2 }), null);
  assert.equal(validRate({ game: "reversi", rating: "1" }), null);
  assert.equal(validRate({ rating: 1 }), null);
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

test("ゲーム選択の種類の中の順：高評価が上、低評価が下（同じ評価の中は遊ばれた回数の順）", () => {
  const games = [
    { id: "a", name: "ことば" },
    { id: "b", name: "あいうえお" },
    { id: "c", name: "さかな" },
    { id: "d", name: "かるた" },
  ];
  const plays: Record<string, number> = { c: 5, a: 2 };
  const ratings: Record<string, Rating> = { c: -1, d: 1 };
  const order = byPlays(games, (id) => plays[id] ?? 0, (id) => ratings[id] ?? 0).map((x) => x.id);
  assert.deepEqual(order, ["d", "a", "b", "c"]);
});
