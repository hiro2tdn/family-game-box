import assert from "node:assert/strict";
import {
  applyAction,
  createInitialState,
  getResult,
  HEIGHT,
  makeCourse,
  WALL,
  reachable,
  stepBall,
  tiltFromAngles,
  type Ball,
} from "../src/games/tilt/engine";
import type { Course, TiltState } from "../src/games/tilt/types";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): TiltState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}

test("同じシード・同じむずかしさなら同じコース（どの端末でも同じ）", () => {
  assert.deepEqual(makeCourse(123, "normal"), makeCourse(123, "normal"));
  assert.notDeepEqual(makeCourse(123, "normal"), makeCourse(124, "normal"));
});

test("迷路：どのコースも、落とし穴を通らずにゴールまで行ける。ゴールは上の段、スタートは下の段", () => {
  for (const level of ["easy", "normal", "hard"] as const) {
    for (let seed = 1; seed <= 60; seed++) {
      const c = makeCourse(seed * 101, level);
      assert.ok(reachable(c), `${level} ${seed}`);
      assert.equal(c.rows, c.cols * 1.5);
      assert.ok(c.traps.length >= 1);
      assert.ok(c.goal.y < 1 / c.cols && c.start.y > HEIGHT - 1 / c.cols);
      // ボールはマスの通り道（かべとかべの間）を通れる大きさ
      assert.ok(c.ballR * 2 < 1 / c.cols - WALL * 2);
    }
  }
});

test("じゅんびがそろうまでは動かせない。そろったら場所を知らせられ、穴に入れた人の勝ち", () => {
  let s = createInitialState({ level: "easy" }, 5, 3, ["", "はなこ", ""]);
  assert.deepEqual(s.names, ["豆柴", "はなこ", "パンダ"]);
  assert.equal(applyAction(s, { type: "pos", x: 0.5, y: 0.5 }, 0).ok, false);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "ready" }, 2));
  assert.equal(applyAction(s, { type: "goal", ms: 1000 }, 0).ok, false);
  s = ok(applyAction(s, { type: "ready" }, 1));
  s = ok(applyAction(s, { type: "pos", x: 0.31234, y: 9 }, 1));
  assert.deepEqual(s.pos[1], { x: 0.312, y: HEIGHT });
  assert.equal(applyAction(s, { type: "pos", x: NaN, y: 1 }, 1).ok, false);
  assert.equal(getResult(s), null);
  s = ok(applyAction(s, { type: "goal", ms: 12345 }, 1));
  assert.deepEqual(getResult(s), { winner: 1, winners: [1], reason: "はなこが12.3秒で穴に入れた！" });
  assert.equal(applyAction(s, { type: "goal", ms: 13000 }, 0).ok, false, "先に入れた人だけが勝ち");
  assert.equal(applyAction(s, { type: "ready" }, 9).ok, false);
});

test("1人ならタイムアタック", () => {
  let s = createInitialState({ level: "hard" }, 9, 1, []);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "goal", ms: 8000 }, 0));
  assert.equal(getResult(s)!.reason, "8.0秒でクリア！");
});

test("ボール：傾けた向きにころがり、かべは通りぬけない", () => {
  const empty: Course = { ...makeCourse(1, "easy"), walls: [], traps: [] };
  let b: Ball = { x: 0.5, y: 0.75, vx: 0, vy: 0 };
  for (let i = 0; i < 20; i++) b = stepBall(empty, b, { x: 1, y: 0 }, 1 / 60).ball;
  assert.ok(b.x > 0.5 && b.vx > 0 && Math.abs(b.y - 0.75) < 1e-9, "右に傾けると右へ");
  for (let i = 0; i < 600; i++) b = stepBall(empty, b, { x: 1, y: 0 }, 1 / 60).ball;
  assert.ok(b.x <= 1 - empty.ballR + 1e-9, "わくの外には出ない");
  // 本物の迷路で、でたらめに傾けつづけても、かべのないところしか通らない
  for (const level of ["easy", "normal", "hard"] as const) {
    const c = { ...makeCourse(7, level), traps: [] };
    const cellOf = (p: { x: number; y: number }) => [Math.floor(p.x * c.cols), Math.floor((p.y / HEIGHT) * c.rows)];
    let ball: Ball = { ...c.start, vx: 0, vy: 0 };
    let tilt = { x: 1, y: -1 };
    let seed = 3;
    for (let i = 0; i < 240 * 60; i++) {
      if (i % 120 === 0) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        tilt = { x: ((seed >> 8) % 3) - 1, y: ((seed >> 12) % 3) - 1 };
      }
      const [i0, j0] = cellOf(ball);
      ball = stepBall(c, ball, tilt, 1 / 240).ball;
      const [i1, j1] = cellOf(ball);
      if (i0 === i1 && j0 === j1) continue;
      assert.equal(Math.abs(i1 - i0) + Math.abs(j1 - j0), 1, "となりのマスへしか動かない");
      const k = j0 * c.cols + i0;
      if (i1 > i0) assert.ok(c.open[k] & 1, `${level}: 右のかべをぬけた`);
      if (i1 < i0) assert.ok(c.open[k - 1] & 1, `${level}: 左のかべをぬけた`);
      if (j1 > j0) assert.ok(c.open[k] & 2, `${level}: 下のかべをぬけた`);
      if (j1 < j0) assert.ok(c.open[k - c.cols] & 2, `${level}: 上のかべをぬけた`);
    }
  }
  // 傾きの角度：右が下がると x が正、手前が下がると y が正。25度でいっぱい
  assert.deepEqual(tiltFromAngles(50, -12.5), { x: -0.5, y: 1 });
});

test("ゴールの穴は、ゆっくりなら入り、速すぎると通りすぎる。落とし穴には必ず落ちる", () => {
  const c = makeCourse(2, "normal");
  const slow = stepBall(c, { ...c.goal, vx: 0.1, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(slow.fell, "goal");
  const fast = stepBall(c, { ...c.goal, vx: 1.5, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(fast.fell, null);
  const trap = stepBall(c, { ...c.traps[0], vx: 1.5, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(trap.fell, "trap");
});

done();
