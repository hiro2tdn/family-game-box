import assert from "node:assert/strict";
import {
  applyAction,
  BALL_R,
  createInitialState,
  getResult,
  HEIGHT,
  makeCourse,
  reachable,
  slopeAt,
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

test("どのコースも、傾ければ登れる坂だけを通ってゴールまで行ける", () => {
  for (const level of ["easy", "normal", "hard"] as const) {
    for (let seed = 1; seed <= 60; seed++) {
      const c = makeCourse(seed * 101, level);
      assert.ok(reachable(c), `${level} ${seed}`);
      assert.ok(c.traps.length >= 1);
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

test("ボール：傾けた向きにころがり、かべで止まり、山は下る", () => {
  const flat: Course = { start: { x: 0.5, y: 1.4 }, goal: { x: 0.5, y: 0.1 }, bumps: [], traps: [] };
  let b: Ball = { ...flat.start, vx: 0, vy: 0 };
  for (let i = 0; i < 20; i++) b = stepBall(flat, b, { x: 1, y: 0 }, 1 / 60).ball;
  assert.ok(b.x > flat.start.x && b.vx > 0 && Math.abs(b.y - flat.start.y) < 1e-9, "右に傾けると右へ");
  for (let i = 0; i < 600; i++) b = stepBall(flat, b, { x: 1, y: 0 }, 1 / 60).ball;
  assert.ok(b.x <= 1 - BALL_R + 1e-9, "かべの外には出ない");
  const c = makeCourse(1, "easy");
  // 坂の上では、傾けなくても低い方へころがる
  const hill = c.bumps.find((h) => h.h > 0)!;
  const p = { x: hill.x + hill.r * 0.7, y: hill.y };
  const s = slopeAt(c, p.x, p.y);
  const r = stepBall(c, { ...p, vx: 0, vy: 0 }, { x: 0, y: 0 }, 0.1).ball;
  assert.ok(r.vx * s.x + r.vy * s.y < 0, "高い方とは反対へ");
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
