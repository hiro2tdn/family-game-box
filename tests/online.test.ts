import assert from "node:assert/strict";
import { classifyEntry, resolveHostSeat, seatOf, shouldSendSync } from "../src/platform/online/sync";
import { isRoomCode, randomRoomCode } from "../src/shared/room-protocol";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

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

test("チーム：host の席から自分の席を求める。ランダムはシードで決まる", () => {
  assert.equal(seatOf(true, 0), 0);
  assert.equal(seatOf(false, 0), 1);
  assert.equal(seatOf(false, 1), 0);
  assert.equal(resolveHostSeat(1, 999), 1);
  assert.equal(resolveHostSeat("random", 42), resolveHostSeat("random", 42));
  const seen = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((seed) => resolveHostSeat("random", seed)));
  assert.equal(seen.size, 2);
});

test("受け取った指し手：続きなら追加、古ければ無視、飛んでいれば全体を求める", () => {
  assert.equal(classifyEntry(3, 3), "append");
  assert.equal(classifyEntry(3, 2), "duplicate");
  assert.equal(classifyEntry(3, 5), "gap");
});

console.log(`\n${passed} tests passed`);
