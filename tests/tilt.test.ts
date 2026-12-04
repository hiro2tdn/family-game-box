import assert from "node:assert/strict";
import {
  applyAction,
  createInitialState,
  getResult,
  HEIGHT,
  makeCourse,
  MIN_SHORTCUT_WIDTH,
  onRoad,
  separated,
  stepBall,
  tiltFromAngles,
  type Ball,
} from "../src/games/tilt/engine";
import type { TiltState } from "../src/games/tilt/types";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): TiltState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}

test("同じシード・同じむずかしさなら同じコース（どの端末でも同じ）", () => {
  assert.deepEqual(makeCourse(123, "normal"), makeCourse(123, "normal"));
  assert.notDeepEqual(makeCourse(123, "normal"), makeCourse(124, "normal"));
});

test("コース：1本の道が、くっつかずに、コースいっぱいを使って下から上へ続く", () => {
  const widths: number[] = [];
  for (const level of ["easy", "normal", "hard"] as const) {
    for (let seed = 1; seed <= 60; seed++) {
      const c = makeCourse(seed * 101, level);
      assert.ok(separated(c), `${level} ${seed}`);
      const xs = c.path.map((p) => p.x);
      const ys = c.path.map((p) => p.y);
      // 道がコースの外にはみ出さない
      assert.ok(Math.min(...xs) >= c.width / 2 && Math.max(...xs) <= 1 - c.width / 2);
      assert.ok(Math.min(...ys) >= c.width / 2 && Math.max(...ys) <= HEIGHT - c.width / 2);
      // 左右も上下もいっぱいに使う
      assert.ok(Math.max(...xs) - Math.min(...xs) > 0.6 && Math.max(...ys) - Math.min(...ys) > 1.1);
      assert.ok(c.start.y > 1.2 && c.goal.y < 0.3, "スタートは下、ゴールは上");
    }
    widths.push(makeCourse(1, level).width);
  }
  assert.ok(widths[0] > widths[1] && widths[1] > widths[2], "むずかしいほど道がせまい");
});

test("近道：本道の折り返しを省く細い橋。近くなる分が多いほどせまい", () => {
  for (const level of ["easy", "normal", "hard"] as const) {
    for (let seed = 1; seed <= 40; seed++) {
      const c = makeCourse(seed * 101, level);
      assert.ok(c.shortcuts.length >= 2, `${level} ${seed}`);
      for (const s of c.shortcuts) {
        assert.ok(s.width < c.width && s.width >= MIN_SHORTCUT_WIDTH, "本道よりせまい");
        assert.ok(s.saves >= 0.3, "近くなる");
        // 両はしは本道の上。橋のまん中も道の上で、横に出ると落ちる
        assert.ok(onRoad(c, s.from) && onRoad(c, s.to));
        const mid = { x: (s.from.x + s.to.x) / 2, y: (s.from.y + s.to.y) / 2 };
        assert.ok(onRoad(c, mid));
        assert.ok(!onRoad(c, { x: mid.x + s.width / 2 + 0.005, y: mid.y }), `${level} ${seed} 橋の横`);
      }
      const sorted = [...c.shortcuts].sort((a, b) => a.saves - b.saves);
      for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].width <= sorted[i - 1].width, "近いほどせまい");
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

test("ボール：傾けた向きにころがり、道からはみ出すと落ちる", () => {
  const c = makeCourse(1, "normal");
  const p = c.path[Math.floor(c.path.length / 2)];
  let b: Ball = { ...p, vx: 0, vy: 0 };
  const r1 = stepBall(c, b, { x: 1, y: 0 }, 1 / 60);
  assert.ok(r1.ball.x > p.x && r1.ball.vx > 0 && r1.fell === null, "右に傾けると右へ");
  // 道のまん中から真横に道幅の半分より出ると落ちる
  assert.ok(onRoad(c, p));
  const q = c.path[Math.floor(c.path.length / 2) + 1];
  const l = Math.hypot(q.x - p.x, q.y - p.y);
  const side = { x: p.x - ((q.y - p.y) / l) * (c.width / 2 + 0.01), y: p.y + ((q.x - p.x) / l) * (c.width / 2 + 0.01) };
  assert.equal(stepBall(c, { ...side, vx: 0, vy: 0 }, { x: 0, y: 0 }, 1 / 240).fell, "off");
  // 傾けつづけると、いつかは落ちる
  let fell = false;
  for (let i = 0; i < 240 * 20 && !fell; i++) {
    const r = stepBall(c, b, { x: 1, y: 0.3 }, 1 / 240);
    b = r.ball;
    fell = r.fell === "off";
  }
  assert.ok(fell);
  // 傾きの角度：右が下がると x が正、手前が下がると y が正。25度でいっぱい
  assert.deepEqual(tiltFromAngles(50, -12.5), { x: -0.5, y: 1 });
});

test("ゴールの穴は、ゆっくりなら入り、速すぎると通りすぎる", () => {
  const c = makeCourse(2, "normal");
  const slow = stepBall(c, { ...c.goal, vx: 0.1, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(slow.fell, "goal");
  const fast = stepBall(c, { ...c.goal, vx: 1.15, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.notEqual(fast.fell, "goal");
});

done();
