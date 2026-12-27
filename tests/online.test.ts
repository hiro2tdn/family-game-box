import assert from "node:assert/strict";
import {
  playersNote,
  playersRange,
  againReady,
  assignSeats,
  freeColor,
  seatColorsFor,
  cleanName,
  cleanStamp,
  cpuChoices,
  cpuSeatsOf,
  DEFAULT_NAMES,
  displayName,
  fitsPlayers,
  cleanView,
  normalizeMatch,
  playersOf,
  resolveHostSeat,
  seatCountFor,
  seatLabels,
  seatNames,
  seatOfMember,
  STAMPS,
  cleanMembers,
  lobbyKey,
  readyAll,
  stampsFor,
} from "../src/platform/online/sync";
import { makeSession } from "../src/platform/session";
import type { Session } from "../src/platform/session";
import { CODE_CHARS, normalizeCode, randomCode } from "../src/shared/family";
import { isRoomCode } from "../src/shared/room-protocol";
import { test } from "vitest";

test("部屋コードは6文字の英大文字と数字（まぎらわしい 0・O・1・I は使わない）", () => {
  assert.ok(isRoomCode("K7M2QX"));
  assert.ok(!isRoomCode("K7M2Q") && !isRoomCode("K7M2QXA") && !isRoomCode("k7m2qx") && !isRoomCode("K7M2Q0") && !isRoomCode("KOM2QX"));
  for (const c of "0O1I") assert.ok(!CODE_CHARS.includes(c));
  assert.equal(CODE_CHARS.length, 32);
  for (let i = 0; i < 200; i++) assert.ok(isRoomCode(randomCode()));
  assert.notEqual(randomCode(), randomCode());
});

test("入力された部屋コードをそろえる（全角・小文字・空白・ハイフン）。形が違えば空", () => {
  assert.equal(normalizeCode(" k7m-2qx "), "K7M2QX");
  assert.equal(normalizeCode("Ｋ７Ｍ２ＱＸ"), "K7M2QX");
  assert.equal(normalizeCode("K7M2Q"), "");
  assert.equal(normalizeCode("K0M2QX"), "");
  assert.equal(normalizeCode(null), "");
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

test("サーバーが保存してあったゲームを確かめる（id のない前の版のものは id が -1）", () => {
  const session: Session = { gameId: "x", options: {}, seed: 1, log: [] };
  assert.deepEqual(normalizeMatch({ id: 5, session, seats: [0, 1, 2] }), { id: 5, session, seats: [0, 1, 2] });
  assert.equal(normalizeMatch({ session, seats: [0, 1] })?.id, -1);
  assert.equal(normalizeMatch({ session, hostSeat: 1 }), null);
  assert.equal(normalizeMatch({ session }), null);
  assert.equal(normalizeMatch(null), null);
});

test("スマホが受け取った見え方を確かめる", () => {
  const view = { id: 3, gameId: "reversi", options: {}, players: 2, seats: [0, 1], step: 0, state: { a: 1 }, result: null };
  assert.deepEqual(cleanView(view), view);
  assert.deepEqual(cleanView({ ...view, held: [2, 1, 2] })?.held, [1, 2]);
  assert.equal(cleanView({ ...view, state: null })?.state, null, "参加していない人には state がない");
  assert.equal(cleanView({ ...view, id: "3" }), null);
  assert.equal(cleanView({ ...view, step: -1 }), null);
  assert.equal(cleanView({ ...view, state: undefined }), null);
  assert.equal(cleanView({ ...view, result: "win" }), null);
  assert.equal(cleanView({ session: {}, seats: [0] }), null);
});

test("ゲームの人数：部屋にいる人数が範囲内なら遊べる", () => {
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 2 }, 2), true);
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 2 }, 3), false);
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 6 }, 5), true);
  assert.equal(fitsPlayers({ minPlayers: 2, maxPlayers: 6 }, 1), false);
});

test("一人のとき（デバッグ用）：人だけのゲームも、テスト用の CPU で席を埋めて遊べる", () => {
  const g = { minPlayers: 3, maxPlayers: 4, cpuAction: () => 0 };
  assert.equal(fitsPlayers(g, 1), true);
  assert.equal(fitsPlayers(g, 2), false, "2人なら今までどおり");
  assert.equal(seatCountFor(g, 1), 3, "少なくとも最小の人数");
  assert.equal(seatCountFor(g, 1, 3), 4);
  assert.deepEqual(cpuChoices(g, 1), [2, 3]);
  assert.equal(seatCountFor(g, 3), 3);
  assert.deepEqual(cpuChoices(g, 3), []);
});

test("一人でも遊べるゲーム（minPlayers: 1）は、一人なら CPU を入れずに1席で始める", () => {
  const g = { minPlayers: 1, maxPlayers: 4, cpuAction: () => 0 };
  assert.equal(fitsPlayers(g, 1), true);
  assert.equal(seatCountFor(g, 1), 1);
  assert.equal(seatCountFor(g, 1, 3), 1, "CPU の数が残っていても入れない");
  assert.deepEqual(cpuChoices(g, 1), []);
  assert.equal(seatCountFor(g, 2), 2);
});

test("一人で2席のゲーム：自分の席は選んだ通り（ランダムも可）、残りの席が CPU", () => {
  assert.deepEqual(assignSeats([0], 0, 5, 2), [0]);
  assert.deepEqual(assignSeats([0], 1, 5, 2), [1]);
  const seats = new Set(Array.from({ length: 20 }, (_, seed) => assignSeats([0], "random", seed, 2)[0]));
  assert.deepEqual([...seats].sort(), [0, 1]);
  assert.deepEqual(cpuSeatsOf({ seats: [1] }, 2), [0]);
  assert.deepEqual(cpuSeatsOf({ seats: [0] }, 2), [1]);
  // 2人で遊ぶときは CPU なし
  assert.deepEqual(cpuSeatsOf({ seats: [1, 0] }, 2), []);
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
    const cpus = cpuSeatsOf({ seats }, 4);
    assert.equal(cpus.length, 2);
    assert.ok(!cpus.includes(seats[0]) && !cpus.includes(seats[2]));
  }
  assert.equal(firsts.size, 4, "どの席にもなりうる");
  const solo = new Set(Array.from({ length: 30 }, (_, seed) => assignSeats([0], 0, seed, 3)[0]));
  assert.equal(solo.size, 3, "一人で3席でも、席の選び方は使わずランダム");
});

test("一人で、席の数が決まっていないゲーム（CPU はゲームの中）：席は0で CPU の席はなし", () => {
  assert.deepEqual(assignSeats([0], "random", 7), [0]);
  assert.deepEqual(cpuSeatsOf({ seats: [0] }, 1), []);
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
  assert.equal(makeSession("stopwatch", {}, 1, 3, ["", "", ""]).names, undefined);
  assert.deepEqual(makeSession("stopwatch", {}, 1, 3, ["", "はなこ", ""]).names, ["", "はなこ", ""]);
  const bad = normalizeMatch({ session: { ...makeSession("stopwatch", {}, 1, 2), names: [" たろう ", 5] }, seats: [0, 1] });
  assert.deepEqual(bad?.session.names, ["たろう", ""]);
  const notArray = normalizeMatch({ session: { ...makeSession("stopwatch", {}, 1, 2), names: "x" }, seats: [0, 1] });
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
  const m = { session: makeSession("stopwatch", {}, 1, 3), seats: [0, 2, -1, 1] };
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
  assert.equal(freeColor([]), 0);
  assert.equal(freeColor([0, 1]), 2);
  assert.equal(freeColor([2, 0, -1]), 1, "空いている色のうち番号の小さいもの");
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
  eq(playersNote({ minPlayers: 1, maxPlayers: 4, seats: { min: 2, max: 4 } }), "2〜4人用（人が足りない分は CPU）");
  eq(playersNote({ minPlayers: 1, maxPlayers: 4, seats: { min: 3, max: 4 } }), "3〜4人用（人が足りない分は CPU）");
  eq(playersNote({ minPlayers: 1, maxPlayers: 4 }), "1〜4人用");
  eq(playersNote({ minPlayers: 3, maxPlayers: 4 }), "3〜4人用");
  eq(playersRange({ minPlayers: 1, maxPlayers: 4, seats: { min: 2, max: 4 } }), "2〜4人用");
  eq(playersRange({ minPlayers: 2, maxPlayers: 2 }), "2人用");
});

test("準備OK：今部屋にいる人がみんな押したらそろう。ゲーム選択が変わったら別のものになる", () => {
  assert.equal(readyAll([0, 1, 2], [0, 2]), false);
  assert.equal(readyAll([0, 1, 2], [2, 1, 0]), true);
  assert.equal(readyAll([0, 2], [0, 1, 2]), true, "部屋を出た人が押していても構わない");
  assert.equal(readyAll([], []), false);
  const l = { gameId: "stopwatch", options: {}, hostSeat: "random" as const };
  assert.equal(lobbyKey(l), lobbyKey({ ...l }));
  assert.notEqual(lobbyKey(l), lobbyKey({ ...l, cpus: 1 }));
  assert.notEqual(lobbyKey(l), lobbyKey({ ...l, gameId: "reversi" }));
  assert.deepEqual(cleanMembers([2, 0, 2, -1, 1.5, "1"]), [0, 2]);
  assert.deepEqual(cleanMembers(null), []);
});
