import assert from "node:assert/strict";
import { cpuAction } from "../src/games/boxes/cpu";
import {
  applyAction,
  boxesOf,
  createInitialState,
  getResult,
  GRIDS,
  getTurn,
  hLine,
  lineAt,
  lineCount,
  openLines,
  scoresOf,
  sidesOf,
  vLine,
} from "../src/games/boxes/engine";
import type { BoxesSize, BoxesState, Grid } from "../src/games/boxes/types";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): BoxesState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}
const line = (l: number) => ({ type: "line" as const, line: l });

/** 3×3 の盤（テストで使う小さな盤） */
const G3: Grid = { cols: 3, rows: 3 };
/** 3×3 の盤の状態（小さな盤でルールを確かめる） */
function small3(players: number, names: string[] = []): BoxesState {
  const s = createInitialState({ size: "small" }, players, names);
  return { ...s, ...G3, lines: Array(lineCount(G3)).fill(-1), boxes: Array(9).fill(-1) };
}

test("初期状態：盤はどれも縦長。線の数・はこの数・席0から", () => {
  for (const size of ["small", "medium", "large"] as BoxesSize[]) {
    const s = createInitialState({ size }, 2, []);
    assert.ok(s.rows > s.cols, "縦長");
    assert.equal(s.boxes.length, s.cols * s.rows);
    assert.equal(s.lines.length, (s.rows + 1) * s.cols + s.rows * (s.cols + 1));
  }
  const m = createInitialState({ size: "medium" }, 2, []);
  assert.deepEqual([m.cols, m.rows], [4, 6]);
  assert.equal(m.lines.length, 58);
  const s = small3(4, ["", "", "", ""]);
  assert.equal(lineCount(G3), 24);
  assert.equal(s.boxes.length, 9);
  assert.equal(s.players, 4);
  assert.equal(getTurn(s), 0);
  assert.equal(getResult(s), null);
});

test("線の番号と形・はこの辺の対応", () => {
  for (const g of [G3, ...Object.values(GRIDS)]) {
    const count = new Map<number, number>();
    for (let l = 0; l < lineCount(g); l++) {
      const { dir, r, c } = lineAt(g, l);
      assert.equal(dir === "h" ? hLine(g, r, c) : vLine(g, r, c), l);
      // 線に接するはこは、その線を辺に持つ
      for (const b of boxesOf(g, l)) {
        assert.ok(sidesOf(g, b).includes(l));
        count.set(b, (count.get(b) ?? 0) + 1);
      }
    }
    // どのはこも、ちょうど4本の線に接する
    assert.equal(count.size, g.cols * g.rows);
    for (const n of count.values()) assert.equal(n, 4);
    // ふちの線ははこ1つ、内側の線ははこ2つ
    assert.equal(boxesOf(g, hLine(g, 0, 0)).length, 1);
    assert.equal(boxesOf(g, hLine(g, 1, 0)).length, 2);
    assert.equal(boxesOf(g, hLine(g, g.rows, 0)).length, 1);
    assert.equal(boxesOf(g, vLine(g, 0, g.cols)).length, 1);
  }
});

test("線を引くと次の人の番。番でない人・引いてある線・おかしな線は弾く", () => {
  let s = small3(3);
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
  let s = small3(2);
  const [top, bottom, left, right] = sidesOf(G3, 0);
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
  let s = small3(2);
  const shared = vLine(G3, 0, 1);
  const others = [...sidesOf(G3, 0), ...sidesOf(G3, 1)].filter((l) => l !== shared);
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
function playOut(size: BoxesSize, players: number, seed: number): BoxesState {
  let s = createInitialState({ size }, players, []);
  let n = 0;
  while (getTurn(s) >= 0) {
    const t = getTurn(s);
    s = ok(applyAction(s, cpuAction(s, t, mixSeed(seed, n++)), t));
    assert.ok(n <= s.lines.length);
  }
  return s;
}

test("最後まで遊ぶと全部の線が引かれ、はこの合計は盤のはこの数。結果は1位の人", () => {
  for (const players of [2, 3, 4]) {
    for (let seed = 0; seed < 5; seed++) {
      const s = playOut(seed % 2 ? "small" : "medium", players, seed);
      assert.equal(openLines(s.lines).length, 0);
      const scores = scoresOf(s);
      assert.equal(scores.reduce((a, b) => a + b, 0), s.cols * s.rows);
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
  const s = small3(3, ["", "はな", ""]);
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
  let s = small3(2);
  const [top, bottom, left, right] = sidesOf(G3, 4);
  s.lines[top] = 0;
  s.lines[bottom] = 1;
  s.lines[left] = 0;
  for (let seed = 0; seed < 10; seed++) assert.deepEqual(cpuAction(s, 0, seed), line(right));
  s = ok(applyAction(s, line(right), 0));
  assert.equal(s.boxes[4], 0);
});

test("CPU：3辺目を作る線は、ほかに引ける線があれば引かない", () => {
  const s = small3(2);
  const [top, , left] = sidesOf(G3, 0);
  s.lines[top] = 0;
  s.lines[left] = 1;
  for (let seed = 0; seed < 30; seed++) {
    const a = cpuAction(s, 0, seed);
    for (const b of boxesOf(G3, a.line)) {
      assert.ok(sidesOf(G3, b).filter((l) => s.lines[l] >= 0).length < 2, "2辺あるはこに3辺目を足さない");
    }
  }
});

test("CPU：同じ状態・同じ seed なら同じ線", () => {
  const s = createInitialState({ size: "large" }, 4, []);
  assert.deepEqual(cpuAction(s, 0, 42), cpuAction(s, 0, 42));
});

test("おかしな開始オプション（前の版の数の大きさなど）でも、中（よこ4×たて6）・2〜4席で始まる", () => {
  const s = createInitialState({ size: 4 } as never, 7, []);
  assert.deepEqual([s.cols, s.rows], [4, 6]);
  assert.equal(s.players, 4);
});

done();
