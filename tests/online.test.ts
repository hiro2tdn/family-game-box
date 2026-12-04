import assert from "node:assert/strict";
import { assignSeats, classifyEntry, cpuSeatsOf, fitsPlayers, normalizeMatch, playersOf, resolveHostSeat, seatOfMember, shouldSendSync } from "../src/platform/online/sync";
import type { Session } from "../src/platform/session";
import { isRoomCode, randomRoomCode } from "../src/shared/room-protocol";
import { done, test } from "./harness";

test("部屋コードは4桁の数字（先頭の0も残す）", () => {
  assert.equal(randomRoomCode(() => 0), "0000");
  assert.equal(randomRoomCode(() => 0.0421), "0421");
  assert.equal(randomRoomCode(() => 0.99999), "9999");
  for (let i = 0; i < 200; i++) assert.ok(isRoomCode(randomRoomCode()));
  assert.ok(!isRoomCode("123") && !isRoomCode("12345") && !isRoomCode("12a4"));
});

test("再接続：同じ対局なら履歴が長い側だけが全体を送り直す", () => {
  assert.equal(shouldSendSync({ len: 5, seed: 1 }, { len: 3, seed: 1 }, false), true);
  assert.equal(shouldSendSync({ len: 3, seed: 1 }, { len: 5, seed: 1 }, true), false);
  assert.equal(shouldSendSync({ len: 4, seed: 1 }, { len: 4, seed: 1 }, true), false); // そろっていれば送らない
});

test("再接続：別の対局になっていたら部屋を作った側（host）を正とする", () => {
  assert.equal(shouldSendSync({ len: 0, seed: 2 }, { len: 9, seed: 1 }, true), true);
  assert.equal(shouldSendSync({ len: 9, seed: 1 }, { len: 0, seed: 2 }, false), false);
});

test("再接続：自分だけが対局中なら送る。どちらも対局していなければ送らない", () => {
  assert.equal(shouldSendSync({ len: 0, seed: 1 }, null, false), true);
  assert.equal(shouldSendSync(null, { len: 3, seed: 1 }, true), false);
  assert.equal(shouldSendSync(null, null, true), false);
});

test("席：2人なら host の選んだ席と残りの席。ランダムはシードで決まる", () => {
  assert.deepEqual(assignSeats([0, 1], 0, 5), [0, 1]);
  assert.deepEqual(assignSeats([0, 1], 1, 5), [1, 0]);
  // 部屋を出た人の番号があいていても、いる人だけに席を割り当てる
  assert.deepEqual(assignSeats([0, 3], 1, 5), [1, -1, -1, 0]);
  assert.equal(resolveHostSeat(1, 999), 1);
  assert.equal(resolveHostSeat("random", 42), resolveHostSeat("random", 42));
  const seen = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((seed) => resolveHostSeat("random", seed)));
  assert.equal(seen.size, 2);
});

test("席：3人以上なら 0〜人数-1 の席をシードで割り当てる（両端末で同じ）", () => {
  for (let seed = 0; seed < 50; seed++) {
    const seats = assignSeats([2, 0, 1, 4], "random", seed);
    assert.deepEqual(seats, assignSeats([0, 1, 2, 4], "random", seed));
    assert.equal(seats[3], -1);
    assert.deepEqual([seats[0], seats[1], seats[2], seats[4]].sort(), [0, 1, 2, 3]);
  }
  const firsts = new Set(Array.from({ length: 30 }, (_, seed) => assignSeats([0, 1, 2], "random", seed)[0]));
  assert.equal(firsts.size, 3, "どの席にもなりうる");
});

test("席：対局からその人の席と、参加している人を求める", () => {
  const session: Session = { gameId: "x", options: {}, seed: 1, log: [] };
  const m = { session, seats: [2, -1, 0, 1] };
  assert.equal(seatOfMember(m, 0), 2);
  assert.equal(seatOfMember(m, 1), null);
  assert.equal(seatOfMember(m, 9), null);
  assert.deepEqual(playersOf(m), [0, 2, 3]);
});

test("保存してあった2人用の形（hostSeat）を読みかえる", () => {
  const session: Session = { gameId: "x", options: {}, seed: 1, log: [] };
  assert.deepEqual(normalizeMatch({ session, hostSeat: 1 })?.seats, [1, 0]);
  assert.deepEqual(normalizeMatch({ session, seats: [0, 1, 2] })?.seats, [0, 1, 2]);
  assert.equal(normalizeMatch({ session }), null);
  assert.equal(normalizeMatch(null), null);
});

test("ゲームの人数：部屋にいる人数が範囲内なら遊べる", () => {
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 2 }, 2), true);
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 2 }, 3), false);
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 6 }, 5), true);
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 6 }, 1), false);
});

test("受け取った指し手：続きなら追加、古ければ無視、飛んでいれば全体を求める", () => {
  assert.equal(classifyEntry(3, 3), "append");
  assert.equal(classifyEntry(3, 2), "duplicate");
  assert.equal(classifyEntry(3, 5), "gap");
});

test("ひとりで2席のゲーム：自分の席は選んだとおり（ランダムも可）、残りの席が CPU", () => {
  assert.deepEqual(assignSeats([0], 0, 5, 2), [0]);
  assert.deepEqual(assignSeats([0], 1, 5, 2), [1]);
  const seats = new Set(Array.from({ length: 20 }, (_, seed) => assignSeats([0], "random", seed, 2)[0]));
  assert.deepEqual([...seats].sort(), [0, 1]);
  const session: Session = { gameId: "reversi", options: {}, seed: 1, players: 2, log: [] };
  assert.deepEqual(cpuSeatsOf({ session, seats: [1] }), [0]);
  assert.deepEqual(cpuSeatsOf({ session, seats: [0] }), [1]);
  // 2人で遊ぶときは CPU なし
  assert.deepEqual(cpuSeatsOf({ session, seats: [1, 0] }), []);
});

test("ひとりで、席の数が決まっていないゲーム（CPU はゲームの中）：席は0で CPU の席はなし", () => {
  assert.deepEqual(assignSeats([0], "random", 7), [0]);
  const session: Session = { gameId: "mugio", options: { cpus: 2 }, seed: 1, players: 1, log: [] };
  assert.deepEqual(cpuSeatsOf({ session, seats: [0] }), []);
});

done();
