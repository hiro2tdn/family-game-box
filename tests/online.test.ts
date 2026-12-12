import assert from "node:assert/strict";
import {
  playersNote,
  playersRange,
  againReady,
  assignSeats,
  resolveColor,
  seatColorsFor,
  classifyEntry,
  cleanName,
  cleanStamp,
  cpuChoices,
  cpuSeatsOf,
  DEFAULT_NAMES,
  displayName,
  fitsPlayers,
  hostHelloReply,
  normalizeMatch,
  playersOf,
  resolveHostSeat,
  seatCountFor,
  seatLabels,
  seatNames,
  seatOfMember,
  shouldSendSync,
  STAMPS,
  cleanMembers,
  lobbyKey,
  readyAll,
  stampsFor,
} from "../src/platform/online/sync";
import { makeSession } from "../src/platform/session";
import type { Session } from "../src/platform/session";
import { decodeKey, FAMILY_ROOM, keyMatches } from "../src/shared/family";
import { isRoomCode } from "../src/shared/room-protocol";
import { test } from "vitest";

test("部屋コードは4桁の数字（家族の部屋も）", () => {
  assert.ok(isRoomCode(FAMILY_ROOM));
  assert.ok(!isRoomCode("123") && !isRoomCode("12345") && !isRoomCode("12a4"));
});

test("家族の合言葉：設定していなければ誰でも、設定していれば合っている人だけ", async () => {
  assert.equal(await keyMatches("", undefined), true);
  assert.equal(await keyMatches("なんでも", ""), true);
  assert.equal(await keyMatches("むぎお大好き", "むぎお大好き"), true);
  assert.equal(await keyMatches("", "むぎお大好き"), false);
  assert.equal(await keyMatches("むぎお", "むぎお大好き"), false);
  assert.equal(await keyMatches(undefined, "むぎお大好き"), false);
  // 前後の空白・全角と半角・大文字と小文字の違いは同じとみなす
  assert.equal(await keyMatches(" Ｍｕｇｉｏ１ ", "mugio1"), true);
  // ヘッダーで送るときは encodeURIComponent したもの
  assert.equal(decodeKey(encodeURIComponent("むぎお大好き")), "むぎお大好き");
  assert.equal(decodeKey("%E3%81"), "");
  assert.equal(decodeKey(null), "");
});

test("再接続：同じゲームなら履歴が長い側だけが全体を送り直す", () => {
  assert.equal(shouldSendSync({ len: 5, seed: 1 }, { len: 3, seed: 1 }, false), true);
  assert.equal(shouldSendSync({ len: 3, seed: 1 }, { len: 5, seed: 1 }, true), false);
  assert.equal(shouldSendSync({ len: 4, seed: 1 }, { len: 4, seed: 1 }, true), false); // そろっていれば送らない
});

test("再接続：別のゲームになっていたら部屋を作った側（host）を正とする", () => {
  assert.equal(shouldSendSync({ len: 0, seed: 2 }, { len: 9, seed: 1 }, true), true);
  assert.equal(shouldSendSync({ len: 9, seed: 1 }, { len: 0, seed: 2 }, false), false);
});

test("再接続：自分だけがゲーム中なら送る。どちらもゲームしていなければ送らない", () => {
  assert.equal(shouldSendSync({ len: 0, seed: 1 }, null, false), true);
  assert.equal(shouldSendSync(null, { len: 3, seed: 1 }, true), false);
  assert.equal(shouldSendSync(null, null, true), false);
});

test("再接続：みんながゲーム選択に戻ったあとで戻ってきた人は、前のゲームにみんなを引き戻さず、ゲーム選択に戻る", () => {
  // 中継役はゲーム選択にいて、戻ってきた人は切れる前のゲーム（シード7）を持っている
  assert.equal(hostHelloReply(null, { len: 12, seed: 7 }, [7]), "setup");
  // 中継役が知らないゲームなら（中継役が入れかわった直後など）、今までどおり送ってもらって続ける
  assert.equal(hostHelloReply(null, { len: 12, seed: 7 }, [3]), null);
  // 中継役が別のゲーム中なら、中継役のゲームを送る
  assert.equal(hostHelloReply({ len: 2, seed: 9 }, { len: 12, seed: 7 }, [7]), "sync");
  // 同じゲームなら、履歴が長い側が送る
  assert.equal(hostHelloReply({ len: 5, seed: 7 }, { len: 3, seed: 7 }, []), "sync");
  assert.equal(hostHelloReply({ len: 3, seed: 7 }, { len: 5, seed: 7 }, []), null);
  // どちらもゲームしていなければ、ゲーム選択を送る
  assert.equal(hostHelloReply(null, null, [7]), "lobby");
});

test("席：2人なら host の選んだ席と残りの席。ランダムはシードで決まる", () => {
  assert.deepEqual(assignSeats([0, 1], 0, 5), [0, 1]);
  assert.deepEqual(assignSeats([0, 1], 1, 5), [1, 0]);
  // 部屋を出た人の番号が空いていても、いる人だけに席を割り当てる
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

test("席：ゲームからその人の席と、参加している人を求める", () => {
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

test("受け取った操作：続きなら追加、同じものは無視、同じ位置に別の手なら食い違い、飛んでいれば全体を求める", () => {
  const e = (n: number) => ({ kind: "action", player: n, action: { n } });
  const log = [e(0), e(1), e(2)];
  assert.equal(classifyEntry(log, 3, e(3)), "append");
  assert.equal(classifyEntry(log, 2, e(2)), "duplicate");
  assert.equal(classifyEntry(log, 2, e(9)), "conflict");
  assert.equal(classifyEntry(log, 5, e(5)), "gap");
});

test("一人で2席のゲーム：自分の席は選んだ通り（ランダムも可）、残りの席が CPU", () => {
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

test("席の数を選べるゲーム（2〜4席）：人＋CPU が席の数。足りない分は必ず CPU", () => {
  const g = { seats: { min: 2, max: 4 } };
  assert.equal(seatCountFor(g, 1), 2, "一人なら CPU 1人");
  assert.equal(seatCountFor(g, 1, 3), 4);
  assert.equal(seatCountFor(g, 2), 2);
  assert.equal(seatCountFor(g, 2, 2), 4);
  assert.equal(seatCountFor(g, 2, 5), 4, "多すぎる CPU は減らす");
  assert.equal(seatCountFor(g, 3, -1), 3);
  assert.equal(seatCountFor(g, 2, Number.NaN), 2);
  assert.equal(seatCountFor(g, 4, 2), 4);
  assert.deepEqual(cpuChoices(g, 1), [1, 2, 3]);
  assert.deepEqual(cpuChoices(g, 2), [0, 1, 2]);
  assert.deepEqual(cpuChoices(g, 3), [0, 1]);
  assert.deepEqual(cpuChoices(g, 4), [], "選べるものが1つなら欄を出さない");
  // 席の数が決まっているゲーム・決まっていないゲームは今までどおり
  assert.equal(seatCountFor({ seats: 2 }, 1, 3), 2);
  assert.equal(seatCountFor({}, 3, 2), 3);
  assert.deepEqual(cpuChoices({ seats: 2 }, 1), []);
  assert.deepEqual(cpuChoices({}, 1), []);
});

test("CPU を入れて3席以上：人はどの席にもなりうる。残りの席が CPU", () => {
  const firsts = new Set<number>();
  for (let seed = 0; seed < 40; seed++) {
    const seats = assignSeats([0, 2], "random", seed, 4);
    assert.equal(seats[1], -1);
    assert.notEqual(seats[0], seats[2]);
    firsts.add(seats[0]);
    const session: Session = { gameId: "boxes", options: { size: 4 }, seed, players: 4, log: [] };
    const cpus = cpuSeatsOf({ session, seats });
    assert.equal(cpus.length, 2);
    assert.ok(!cpus.includes(seats[0]) && !cpus.includes(seats[2]));
  }
  assert.equal(firsts.size, 4, "どの席にもなりうる");
  const solo = new Set(Array.from({ length: 30 }, (_, seed) => assignSeats([0], 0, seed, 3)[0]));
  assert.equal(solo.size, 3, "一人で3席でも、席の選び方は使わずランダム");
});

test("一人で、席の数が決まっていないゲーム（CPU はゲームの中）：席は0で CPU の席はなし", () => {
  assert.deepEqual(assignSeats([0], "random", 7), [0]);
  const session: Session = { gameId: "renda", options: {}, seed: 1, players: 1, log: [] };
  assert.deepEqual(cpuSeatsOf({ session, seats: [0] }), []);
});

test("名前：前後の空白と改行を除き、6文字まで（絵文字も1文字）", () => {
  assert.equal(cleanName("  はなこ \n"), "はなこ");
  assert.equal(cleanName("あいうえおかきく"), "あいうえおか");
  assert.equal(cleanName("🐶🐱🐶🐱🐶🐱🐶"), "🐶🐱🐶🐱🐶🐱");
  assert.equal(cleanName(undefined), "");
  assert.equal(cleanName(3), "");
});

test("名前：席の順に並べ、名前のない席・CPU の席は既定の呼び名", () => {
  // 人0が席2、人1が席0、人3が席1（人2はいない）。席は4つ
  const names = seatNames([2, 0, -1, 1], ["たろう", "", "じろう", "はなこ"], 4);
  assert.deepEqual(names, ["", "はなこ", "たろう", ""]);
  assert.deepEqual(seatLabels(["A", "B", "C", "D"], names), ["A", "はなこ", "たろう", "D"]);
  assert.deepEqual(seatLabels(["A", "B"], undefined), ["A", "B"]);
});

test("名前：名前があるときだけゲームに入り、保存してあったゲームの名前も整える", () => {
  assert.equal(makeSession("renda", {}, 1, 3, ["", "", ""]).names, undefined);
  assert.deepEqual(makeSession("renda", {}, 1, 3, ["", "はなこ", ""]).names, ["", "はなこ", ""]);
  const bad = normalizeMatch({ session: { ...makeSession("renda", {}, 1, 2), names: [" たろう ", 5] }, seats: [0, 1] });
  assert.deepEqual(bad?.session.names, ["たろう", ""]);
  const notArray = normalizeMatch({ session: { ...makeSession("renda", {}, 1, 2), names: "x" }, seats: [0, 1] });
  assert.equal(notArray?.session.names, undefined);
});

test("名前：入れていない人は人の番号ごとの動物の名前", () => {
  assert.equal(DEFAULT_NAMES[0], "こいぬ");
  assert.equal(displayName(["", "はなこ"], 0), "こいぬ");
  assert.equal(displayName(["", "はなこ"], 1), "はなこ");
  assert.equal(displayName([], 2), "パンダ");
  assert.ok(DEFAULT_NAMES.every((n) => Array.from(n).length <= 4));
});

test("もう一度：参加していて部屋にいる人がみんな押したらそろう。途中で入った人や出た人は待たない", () => {
  const m = { session: makeSession("renda", {}, 1, 3), seats: [0, 2, -1, 1] };
  assert.equal(againReady(m, [0, 1, 2, 3], [0, 1]), false);
  assert.equal(againReady(m, [0, 1, 2, 3], [0, 1, 3]), true, "2番の人は途中から入ったので待たない");
  assert.equal(againReady(m, [0, 1, 2], [0, 1]), true, "3番の人は部屋を出た");
  assert.equal(againReady(m, [2], []), false);
});

test("スタンプは決まったものだけ", () => {
  assert.equal(cleanStamp(0), 0);
  assert.equal(cleanStamp(STAMPS.length - 1), STAMPS.length - 1);
  for (const v of [-1, STAMPS.length, 1.5, "1", null]) assert.equal(cleanStamp(v), null);
});

test("スタンプ：ゲームの前とあとで別のものを6つずつ（結果のスタンプは前と同じ番号）", () => {
  assert.deepEqual(stampsFor("end"), [0, 1, 2, 3, 4, 5]);
  assert.equal(stampsFor("start").length, 6);
  assert.equal(STAMPS[0].text, "たのしかった！");
  const icons = STAMPS.map((s) => s.icon);
  assert.equal(new Set(icons).size, icons.length, "絵はスタンプごとに別");
});

test("色：ほしい色がほかの人に使われていなければその色、使われていたら空いている色", () => {
  assert.equal(resolveColor(3, [0, 1]), 3);
  assert.equal(resolveColor(1, [0, 1]), 2, "使われているので、空いている色のうち番号の小さいもの");
  assert.equal(resolveColor(-1, []), 0, "まだ決めていない");
  assert.equal(resolveColor(9, [0]), 1, "ない色");
  assert.equal(resolveColor("2", []), 0);
});

test("席の色：人の席はその人の色、CPU の席は残りの色", () => {
  // 人0 は席1（色4）、人1 は席0（色0）。席2・3 は CPU
  assert.deepEqual(seatColorsFor([1, 0], [4, 0], 4), [0, 4, 1, 2]);
  // 色が決まっていない人の席も、残りの色
  assert.deepEqual(seatColorsFor([0, 1], [2, -1], 2), [2, 0]);
});

test("保存したゲームの席の色は、正しいときだけ残す", () => {
  const session = makeSession("boxes", {}, 1, 2);
  assert.deepEqual(normalizeMatch({ session, seats: [0, 1], colors: [3, 1] })?.colors, [3, 1]);
  assert.equal(normalizeMatch({ session, seats: [0, 1], colors: [3, 8] })?.colors, undefined);
});


test("playersNote：CPU も含めた遊ぶ人数と、CPU が入るかを、ゲームの設定から作る", () => {
  const eq = (a: string, b: string) => {
    if (a !== b) throw new Error(`${a} != ${b}`);
  };
  eq(playersNote({ minPlayers: 1, maxPlayers: 2, seats: 2 }), "2人用（1人なら CPU と対戦）");
  eq(playersNote({ minPlayers: 1, maxPlayers: 4, seats: { min: 2, max: 4 } }), "2〜4人（人が足りない分は CPU）");
  eq(playersNote({ minPlayers: 1, maxPlayers: 4, seats: { min: 3, max: 4 } }), "3〜4人（人が足りない分は CPU）");
  eq(playersNote({ minPlayers: 1, maxPlayers: 4 }), "1〜4人");
  eq(playersNote({ minPlayers: 3, maxPlayers: 4 }), "3〜4人");
  eq(playersRange({ minPlayers: 1, maxPlayers: 4, seats: { min: 2, max: 4 } }), "2〜4人");
  eq(playersRange({ minPlayers: 2, maxPlayers: 2 }), "2人用");
});

test("準備OK：今部屋にいる人がみんな押したらそろう。ゲーム選択が変わったら別のものになる", () => {
  assert.equal(readyAll([0, 1, 2], [0, 2]), false);
  assert.equal(readyAll([0, 1, 2], [2, 1, 0]), true);
  assert.equal(readyAll([0, 2], [0, 1, 2]), true, "部屋を出た人が押していても構わない");
  assert.equal(readyAll([], []), false);
  const l = { gameId: "renda", options: {}, hostSeat: "random" as const };
  assert.equal(lobbyKey(l), lobbyKey({ ...l }));
  assert.notEqual(lobbyKey(l), lobbyKey({ ...l, cpus: 1 }));
  assert.notEqual(lobbyKey(l), lobbyKey({ ...l, gameId: "reversi" }));
  assert.deepEqual(cleanMembers([2, 0, 2, -1, 1.5, "1"]), [0, 2]);
  assert.deepEqual(cleanMembers(null), []);
});
