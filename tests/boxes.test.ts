import assert from "node:assert/strict";
import { cpuAction } from "../src/games/boxes/cpu";
import {
  applyAction,
  boxesOf,
  createInitialState,
  getResult,
  getTurn,
  hLine,
  lineAt,
  lineCount,
  openLines,
  scoresOf,
  sidesOf,
  vLine,
} from "../src/games/boxes/engine";
import type { BoxesState } from "../src/games/boxes/types";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): BoxesState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}
const line = (l: number) => ({ type: "line" as const, line: l });

test("初期状態：線の数・はこの数・席0から", () => {
  const s = createInitialState({ size: 3 }, 4, ["", "", "", ""]);
  assert.equal(s.lines.length, lineCount(3));
  assert.equal(lineCount(3), 24);
  assert.equal(s.boxes.length, 9);
  assert.equal(s.players, 4);
  assert.equal(getTurn(s), 0);
  assert.equal(getResult(s), null);
});

test("線の番号と形・はこの辺の対応", () => {
  for (const size of [3, 4, 5]) {
    for (let l = 0; l < lineCount(size); l++) {
      const { dir, r, c } = lineAt(size, l);
      assert.equal(dir === "h" ? hLine(size, r, c) : vLine(size, r, c), l);
      // 線に接するはこは、その線を辺に持つ
      for (const b of boxesOf(size, l)) assert.ok(sidesOf(size, b).includes(l));
    }
    // ふちの線ははこ1つ、内側の線ははこ2つ
    assert.equal(boxesOf(size, hLine(size, 0, 0)).length, 1);
    assert.equal(boxesOf(size, hLine(size, 1, 0)).length, 2);
    assert.equal(boxesOf(size, vLine(size, 0, size)).length, 1);
  }
});

test("線を引くと次の人の番。番でない人・引いてある線・おかしな線は弾く", () => {
  let s = createInitialState({ size: 3 }, 3, []);
  assert.equal(applyAction(s, line(0), 1).ok, false);
  s = ok(applyAction(s, line(0), 0));
  assert.equal(s.turn, 1);
  assert.equal(s.lines[0], 0);
  assert.equal(applyAction(s, line(0), 1).ok, false);
  assert.equal(applyAction(s, line(99), 1).ok, false);
  assert.equal(applyAction(s, line(-1), 1).ok, false);
  assert.equal(applyAction(s, { type: "line", line: 1.5 }, 1).ok, false);
  s = ok(applyAction(s, line(1), 1));
  s = ok(applyAction(s, line(2), 2));
  assert.equal(s.turn, 0, "3人なら席2のあとは席0");
});

test("はこを閉じた人のもの。続けてもう一度同じ人の番", () => {
  let s = createInitialState({ size: 3 }, 2, []);
  const [top, bottom, left, right] = sidesOf(3, 0);
  s = ok(applyAction(s, line(top), 0));
  s = ok(applyAction(s, line(bottom), 1));
  s = ok(applyAction(s, line(left), 0));
  s = ok(applyAction(s, line(right), 1));
  assert.equal(s.boxes[0], 1);
  assert.equal(s.turn, 1, "取ったのでもう一度");
  assert.deepEqual(s.last, { line: right, player: 1, made: [0] });
  assert.deepEqual(scoresOf(s), [0, 1]);
});

test("1本で2つのはこを同時に閉じられる", () => {
  let s = createInitialState({ size: 3 }, 2, []);
  const shared = vLine(3, 0, 1);
  const others = [...sidesOf(3, 0), ...sidesOf(3, 1)].filter((l) => l !== shared);
  let p = 0;
  for (const l of [...new Set(others)]) {
    s = ok(applyAction(s, line(l), p));
    p = s.turn;
  }
  const who = s.turn;
  s = ok(applyAction(s, line(shared), who));
  assert.equal(s.boxes[0], who);
  assert.equal(s.boxes[1], who);
  assert.equal(s.last?.made.length, 2);
});

/** CPU どうしで最後まで遊ぶ */
function playOut(size: 3 | 4 | 5, players: number, seed: number): BoxesState {
  let s = createInitialState({ size }, players, []);
  let n = 0;
  while (getTurn(s) >= 0) {
    const t = getTurn(s);
    s = ok(applyAction(s, cpuAction(s, t, mixSeed(seed, n++)), t));
    assert.ok(n <= lineCount(size));
  }
  return s;
}

test("最後まで遊ぶと全部の線が引かれ、はこの合計は盤のはこの数。結果は1位の人", () => {
  for (const players of [2, 3, 4]) {
    for (let seed = 0; seed < 5; seed++) {
      const s = playOut(4, players, seed);
      assert.equal(openLines(s.lines).length, 0);
      const scores = scoresOf(s);
      assert.equal(scores.reduce((a, b) => a + b, 0), 16);
      const r = getResult(s)!;
      assert.ok(r);
      const best = Math.max(...scores);
      const tops = scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
      if (tops.length === 1) assert.equal(r.winner, tops[0]);
      else if (tops.length === players) assert.equal(r.winner, null);
      else assert.deepEqual(r.winners, tops);
      assert.equal(r.details?.length, players);
    }
  }
});

test("結果：同点で1位が2人なら2人とも勝ち。名前を使う", () => {
  const s = createInitialState({ size: 3 }, 3, ["", "はな", ""]);
  s.lines = s.lines.map(() => 0);
  s.boxes = [0, 0, 0, 0, 1, 1, 1, 1, 2];
  const r = getResult(s)!;
  assert.equal(r.winner, null);
  assert.deepEqual(r.winners, [0, 1]);
  assert.equal(r.details?.[0], "1位　オレンジ　4こ");
  assert.equal(r.details?.[1], "1位　はな　4こ");
  assert.equal(r.details?.[2], "3位　ピンク　1こ");
});

test("CPU：閉じられるはこがあれば閉じる", () => {
  let s = createInitialState({ size: 3 }, 2, []);
  const [top, bottom, left, right] = sidesOf(3, 4);
  s.lines[top] = 0;
  s.lines[bottom] = 1;
  s.lines[left] = 0;
  for (let seed = 0; seed < 10; seed++) assert.deepEqual(cpuAction(s, 0, seed), line(right));
  s = ok(applyAction(s, line(right), 0));
  assert.equal(s.boxes[4], 0);
});

test("CPU：3辺目を作る線は、ほかに引ける線があれば引かない", () => {
  const s = createInitialState({ size: 3 }, 2, []);
  const [top, , left] = sidesOf(3, 0);
  s.lines[top] = 0;
  s.lines[left] = 1;
  for (let seed = 0; seed < 30; seed++) {
    const a = cpuAction(s, 0, seed);
    for (const b of boxesOf(3, a.line)) {
      assert.ok(sidesOf(3, b).filter((l) => s.lines[l] >= 0).length < 2, "2辺あるはこに3辺目を足さない");
    }
  }
});

test("CPU：同じ状態・同じ seed なら同じ線", () => {
  const s = createInitialState({ size: 5 }, 4, []);
  assert.deepEqual(cpuAction(s, 0, 42), cpuAction(s, 0, 42));
});

test("おかしな開始オプションでも 4×4・2〜4席で始まる", () => {
  const s = createInitialState({ size: 9 } as never, 7, []);
  assert.equal(s.size, 4);
  assert.equal(s.players, 4);
});

done();
