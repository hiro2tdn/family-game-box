import assert from "node:assert/strict";
import {
  applyAction,
  createInitialState,
  getResult,
  HEIGHT,
  makeCourse,
  MIN_SHORTCUT_WIDTH,
  onRoad,
  roadNear,
  GRASS_BAND,
  cleanStats,
  SURFACES,
  surfaceAt,
  BOOST_SPEED,
  LEVEL_SPEC,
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
  const res = getResult(s)!;
  assert.deepEqual({ ...res, details: undefined }, { winner: 1, winners: [1], reason: "はなこが12.3秒で穴に入れた！", details: undefined });
  assert.equal(applyAction(s, { type: "goal", ms: 13000 }, 0).ok, false, "先に入れた人だけが勝ち");
  assert.equal(applyAction(s, { type: "ready" }, 9).ok, false);
});

test("1人ならタイムアタック", () => {
  let s = createInitialState({ level: "hard" }, 9, 1, []);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "goal", ms: 8000 }, 0));
  assert.equal(getResult(s)!.reason, "8.0秒でクリア！");
});

test("ボール：傾けた向きにころがる。道の外の草むらでは、とてもおそくなる", () => {
  const c = { ...makeCourse(1, "normal"), boosts: [], bumpers: [], warps: [], ice: [] };
  const i0 = Math.floor(c.path.length / 2);
  const p = c.path[i0];
  const r1 = stepBall(c, { ...p, vx: 0, vy: 0 }, { x: 1, y: 0 }, 1 / 60);
  assert.ok(r1.ball.x > p.x && r1.ball.vx > 0 && !r1.goal, "右に傾けると右へ");
  // 道のまん中から真横に道幅の半分より出ると草むら
  const q = c.path[i0 + 1];
  const l = Math.hypot(q.x - p.x, q.y - p.y);
  const side = { x: p.x - ((q.y - p.y) / l) * (c.width / 2 + 0.01), y: p.y + ((q.x - p.x) / l) * (c.width / 2 + 0.01) };
  assert.equal(surfaceAt(c, p), "road");
  assert.equal(surfaceAt(c, side), "grass");
  assert.ok(onRoad(c, p) && !onRoad(c, side));
  // 同じだけ傾けつづけても、草むらでは道よりずっとおそい
  const run = (start: { x: number; y: number }, n: number, d: { x: number; y: number }) => {
    let b: Ball = { ...start, vx: 0, vy: 0 };
    let far = 0;
    for (let i = 0; i < n; i++) {
      b = stepBall(c, b, d, 1 / 240).ball;
      far = Math.max(far, Math.hypot(b.vx, b.vy));
    }
    return far;
  };
  assert.ok(run(side, 60, { x: -(q.y - p.y) / l, y: (q.x - p.x) / l }) <= SURFACES.grass.cap + 1e-9, "草むらはおそい");
  assert.ok(run(p, 60, { x: (q.x - p.x) / l, y: (q.y - p.y) / l }) > SURFACES.grass.cap * 2, "道は速い");
  // 草むらに速いまま入ると、すぐにおそくなる
  let b: Ball = { ...side, vx: 0.9, vy: 0 };
  for (let i = 0; i < 120; i++) b = stepBall(c, b, { x: 0, y: 0 }, 1 / 240).ball;
  assert.ok(Math.hypot(b.vx, b.vy) < 0.2);
  // 傾きの角度：右が下がると x が正、手前が下がると y が正。25度でいっぱい
  assert.deepEqual(tiltFromAngles(50, -12.5), { x: -0.5, y: 1 });
});

test("森：草むらの外には入れず、はね返る。となりの道へ草むらを突っ切ることはできない", () => {
  for (const level of ["easy", "normal", "hard"] as const) {
    const c = { ...makeCourse(3, level), boosts: [], bumpers: [], warps: [] };
    // 真上にずっと傾けつづけても、道と草むらからは出ない
    let b: Ball = { ...c.start, vx: 0, vy: 0 };
    let worst = -1;
    for (let i = 0; i < 240 * 20; i++) {
      b = stepBall(c, b, { x: 0.3, y: -1 }, 1 / 240).ball;
      worst = Math.max(worst, roadNear(c, b).edge);
    }
    assert.ok(worst <= GRASS_BAND + 1e-6, `${level} 森に入った ${worst}`);
    // スタートの段から上の段へは、道を回らないと行けない（上へ傾けるだけでは届かない）
    assert.ok(roadNear(c, b).index < c.path.length * 0.4, `${level} 突っ切れてしまう`);
  }
});

test("記録：場所の知らせといっしょに送られ、結果にみんなの記録が出る", () => {
  let s = createInitialState({ level: "easy" }, 5, 2, ["はなこ", "たろう"]);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "ready" }, 1));
  const st = { grass: 2345, shortcuts: 1, bumps: 3, boosts: 2, warps: 0, progress: 55.4 };
  s = ok(applyAction(s, { type: "pos", x: 0.5, y: 1, st }, 1));
  assert.deepEqual(s.stats[1], { ...st, progress: 55 });
  // おかしな記録は無視する（場所は受け付ける）
  s = ok(applyAction(s, { type: "pos", x: 0.5, y: 1, st: { grass: -1 } as never }, 1));
  assert.equal(s.stats[1]!.grass, 2345);
  s = ok(applyAction(s, { type: "goal", ms: 15000, st: { grass: 500, shortcuts: 2, bumps: 0, boosts: 1, warps: 1, progress: 100 } }, 0));
  assert.deepEqual(getResult(s)!.details, [
    "はなこ：15.0秒でゴール／草むら0.5秒／近道2本／くい0回／ダッシュ1回／ワープ1回",
    "たろう：コースの55%まで／草むら2.3秒／近道1本／くい3回／ダッシュ2回／ワープ0回",
  ]);
  assert.equal(cleanStats(null), null);
});

test("ギミック：ダッシュ板・氷・くい・ワープ", () => {
  for (const level of ["easy", "normal", "hard"] as const) {
    let warps = 0;
    let ice = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const c = makeCourse(seed * 101, level);
      // ダッシュ板とくいは決まった数。ワープと氷は、置ける所がないコースでは減る
      assert.equal(c.boosts.length, LEVEL_SPEC[level].boosts, `${level} ${seed}`);
      assert.equal(c.bumpers.length, LEVEL_SPEC[level].bumpers, `${level} ${seed}`);
      assert.ok(c.warps.length <= LEVEL_SPEC[level].warps && c.ice.length <= LEVEL_SPEC[level].ice);
      warps += c.warps.length;
      ice += c.ice.length;
      // どれも道の上
      for (const o of [...c.boosts, ...c.bumpers, ...c.warps.flatMap((w) => [w.from, w.to])]) assert.ok(onRoad(c, o));
    }
    // ほとんどのコースにはある
    assert.ok(warps >= 36 * LEVEL_SPEC[level].warps && ice >= 30 * LEVEL_SPEC[level].ice, level);
  }
  const c = makeCourse(5, "hard");
  // ダッシュ板に乗ると、矢印の向きに速くなる
  const o = c.boosts[0];
  const r = stepBall(c, { x: o.x, y: o.y, vx: 0, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(r.event, "boost");
  assert.ok(r.ball.vx * o.dx + r.ball.vy * o.dy >= BOOST_SPEED * 0.99);
  // くいに向かうと、はね返る
  const k = c.bumpers[0];
  const ki = roadNear(c, k).index;
  const t0 = c.path[ki - 2];
  const t1 = c.path[ki + 2];
  const tl = Math.hypot(t1.x - t0.x, t1.y - t0.y);
  const t = { x: (t1.x - t0.x) / tl, y: (t1.y - t0.y) / tl };
  const hit = stepBall(c, { x: k.x - t.x * 0.05, y: k.y - t.y * 0.05, vx: t.x * 0.8, vy: t.y * 0.8 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(hit.event, "bump");
  assert.ok(hit.ball.vx * t.x + hit.ball.vy * t.y < 0);
  // ワープの入口に入ると出口へ
  const w = c.warps[0];
  const wr = stepBall(c, { ...w.from, vx: 0.1, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(wr.event, "warp");
  assert.deepEqual({ x: wr.ball.x, y: wr.ball.y }, w.to);
  // 氷の上は止まりにくい
  const z = c.ice[0];
  const ip = c.path[Math.floor((z.from + z.to) / 2)];
  assert.equal(surfaceAt(c, ip), "ice");
});

test("ゴールの穴は、ゆっくりなら入り、速すぎると通りすぎる", () => {
  const c = makeCourse(2, "normal");
  assert.equal(stepBall(c, { ...c.goal, vx: 0.1, vy: 0 }, { x: 0, y: 0 }, 1 / 240).goal, true);
  assert.equal(stepBall(c, { ...c.goal, vx: 1.15, vy: 0 }, { x: 0, y: 0 }, 1 / 240).goal, false);
});

done();
