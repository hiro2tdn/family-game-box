import assert from "node:assert/strict";
import {
  applyAction,
  BOOST_SPEED,
  cleanStats,
  createInitialState,
  dash,
  getResult,
  GRASS_BAND,
  HEIGHT,
  LAPS,
  lapStep,
  COURSES,
  makeCourse,
  MAX_MUDS,
  MUD_GAP,
  MUD_R,
  mudSpot,
  onRoad,
  roadNear,
  rollItem,
  separated,
  SLOW_FACTOR,
  startLap,
  stepBall,
  SURFACES,
  surfaceAt,
  tiltFromAngles,
  type Ball,
} from "../src/games/tilt/engine";
import type { Course, Point, TiltState } from "../src/games/tilt/types";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): TiltState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}
const COURSE_IDS = COURSES.map((c) => c.id);

/** 道の i 番めでの進む向き */
function along(c: Course, i: number) {
  const n = c.path.length - 1;
  const a = c.path[(i - 2 + n) % n];
  const b = c.path[(i + 2) % n];
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
}

/** 少し先の道をめざして傾ける、かんたんなロボット */
function drive(c: Course, b: Ball, slow = false): { ball: Ball; index: number } {
  const n = c.path.length - 1;
  const i = roadNear(c, b).index;
  const t = c.path[(i + 8) % n];
  const dx = t.x - b.x;
  const dy = t.y - b.y;
  const l = Math.hypot(dx, dy) || 1;
  // 速すぎるときは、今の向きと逆に少しブレーキ
  const sp = Math.hypot(b.vx, b.vy);
  const k = sp > 0.6 ? 0.4 : 1;
  const tilt = { x: (dx / l) * k - (sp > 0.6 ? b.vx / sp : 0) * 0.3, y: (dy / l) * k - (sp > 0.6 ? b.vy / sp : 0) * 0.3 };
  const ball = stepBall(c, b, tilt, 1 / 240, slow).ball;
  return { ball, index: roadNear(c, ball).index };
}

test("コースは決まった形（どの端末でも、何回遊んでも同じ）。コースごとにちがうギミック", () => {
  assert.deepEqual(COURSE_IDS, ["meadow", "lake", "forest"]);
  for (const id of COURSE_IDS) assert.deepEqual(makeCourse(id), makeCourse(id));
  assert.deepEqual(createInitialState({ course: "lake" }, 1, 2).course, createInitialState({ course: "lake" }, 999, 2).course);
  // はらっぱ：ダッシュ板だけ、こおりの湖：氷だけ、くいの森：くいだけ
  const kinds = (id: (typeof COURSE_IDS)[number]) => {
    const c = makeCourse(id);
    return [c.boosts.length > 0, c.ice.length > 0, c.bumpers.length > 0];
  };
  assert.deepEqual(kinds("meadow"), [true, false, false]);
  assert.deepEqual(kinds("lake"), [false, true, false]);
  assert.deepEqual(kinds("forest"), [false, false, true]);
  // 知らないコース（むかしの「むずかしさ」の設定など）は、はらっぱ
  assert.equal(createInitialState({ level: "hard" } as never, 1, 1).courseId, "meadow");
});

test("コース：ひとまわりの道が、くっつかずに、コースいっぱいを使う", () => {
  for (const id of COURSE_IDS) {
    const c = makeCourse(id);
    assert.ok(separated(c), id);
    const xs = c.path.map((p) => p.x);
    const ys = c.path.map((p) => p.y);
    // 道と草むらがコースの外にはみ出さない
    const m = c.width / 2 + GRASS_BAND;
    assert.ok(Math.min(...xs) >= m - 1e-6 && Math.max(...xs) <= 1 - m + 1e-6, id);
    assert.ok(Math.min(...ys) >= m - 1e-6 && Math.max(...ys) <= HEIGHT - m + 1e-6, id);
    // 左右も上下もいっぱいに使う
    assert.ok(Math.max(...xs) - Math.min(...xs) > 0.6 && Math.max(...ys) - Math.min(...ys) > 1.1, id);
    // 輪になっている（最後の点は最初の点）。スタート・ゴールの線はいちばん下
    assert.deepEqual(c.path[c.path.length - 1], c.path[0]);
    assert.equal(Math.max(...ys), c.path[0].y);
    // スタートは線の少し手前の道の上
    assert.ok(onRoad(c, c.start), id);
    assert.ok(roadNear(c, c.start).index > c.path.length * 0.9, id);
  }
});

test("周回：見はり所（1/4・2/4・3/4）を順に通ってから線をこえると1周。3周でおしまい", () => {
  const c = makeCourse("forest");
  const n = c.path.length - 1;
  let s = startLap();
  // スタートから少し逆に進んで線をこえても、数えない
  s = lapStep(c, s, n - 3);
  s = lapStep(c, s, 2);
  assert.equal(s.lap, 0);
  // 見はり所を通らずに、線の前後を行ったり来たりしても数えない
  s = lapStep(c, s, n - 2);
  s = lapStep(c, s, 1);
  assert.equal(s.lap, 0);
  // 道を順に進むと、1周ごとに lap が増え、progress もふえていく
  let prev = -1;
  for (let lap = 1; lap <= LAPS; lap++) {
    for (let i = 0; i <= n; i += 2) {
      s = lapStep(c, s, i % n);
      assert.ok(s.progress >= prev - 1e-9, `progress が戻った ${lap} ${i}`);
      prev = s.progress;
    }
    s = lapStep(c, s, 1);
    assert.equal(s.lap, lap);
  }
  assert.equal(s.progress, LAPS);
  // 3周したら、それ以上は増えない
  assert.equal(lapStep(c, s, n / 2).lap, LAPS);
  // 途中の進み：半周で 0.5 くらい
  let h = startLap();
  for (let i = 0; i <= n / 2 + 3; i++) h = lapStep(c, h, i);
  assert.ok(Math.abs(h.progress - 0.5) < 0.05, `${h.progress}`);
});

test("ロボットがコースにそって走ると、3周できる（どのコースでも）", () => {
  for (const id of COURSE_IDS) {
    const c = makeCourse(id);
    let b: Ball = { ...c.start, vx: 0, vy: 0 };
    let s = startLap();
    let t = 0;
    while (s.lap < LAPS && t < 240 * 240) {
      const r = drive(c, b);
      b = r.ball;
      s = lapStep(c, s, r.index);
      t++;
    }
    assert.equal(s.lap, LAPS, id);
  }
});

test("じゅんびがそろうまでは動かせない。そろったら場所を知らせられ、先に3周した人の勝ち", () => {
  let s = createInitialState({ course: "meadow" }, 5, 3, ["", "はなこ", ""]);
  assert.deepEqual(s.names, ["豆柴", "はなこ", "パンダ"]);
  assert.equal(applyAction(s, { type: "pos", x: 0.5, y: 0.5 }, 0).ok, false);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "ready" }, 2));
  assert.equal(applyAction(s, { type: "goal", ms: 1000 }, 0).ok, false);
  assert.equal(applyAction(s, { type: "thunder" }, 0).ok, false);
  s = ok(applyAction(s, { type: "ready" }, 1));
  s = ok(applyAction(s, { type: "pos", x: 0.31234, y: 9 }, 1));
  assert.deepEqual(s.pos[1], { x: 0.312, y: HEIGHT });
  assert.equal(applyAction(s, { type: "pos", x: NaN, y: 1 }, 1).ok, false);
  assert.equal(getResult(s), null);
  s = ok(applyAction(s, { type: "goal", ms: 62345 }, 1));
  const res = getResult(s)!;
  assert.deepEqual({ ...res, details: undefined }, { winner: 1, winners: [1], reason: "はなこが62.3秒で3周ゴール！", details: undefined });
  assert.equal(applyAction(s, { type: "goal", ms: 63000 }, 0).ok, false, "先に3周した人だけが勝ち");
  assert.equal(applyAction(s, { type: "ready" }, 9).ok, false);
});

test("1人ならタイムアタック", () => {
  let s = createInitialState({ course: "forest" }, 9, 1, []);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "goal", ms: 48000 }, 0));
  assert.equal(getResult(s)!.reason, "3周 48.0秒でゴール！");
});

test("ボール：傾けた向きにころがる。道の外の草むらでは、とてもおそくなる", () => {
  const c = { ...makeCourse("meadow"), boosts: [], bumpers: [], ice: [] };
  const i0 = Math.floor(c.path.length / 2);
  const p = c.path[i0];
  const r1 = stepBall(c, { ...p, vx: 0, vy: 0 }, { x: 1, y: 0 }, 1 / 60);
  assert.ok(r1.ball.x > p.x && r1.ball.vx > 0, "右に傾けると右へ");
  // 道のまん中から真横に道幅の半分より出ると草むら
  const t = along(c, i0);
  const side = { x: p.x - t.y * (c.width / 2 + 0.01), y: p.y + t.x * (c.width / 2 + 0.01) };
  assert.equal(surfaceAt(c, p), "road");
  assert.equal(surfaceAt(c, side), "grass");
  assert.ok(onRoad(c, p) && !onRoad(c, side));
  // 同じだけ傾けつづけても、草むらでは道よりずっとおそい
  const run = (start: { x: number; y: number }, n: number, d: { x: number; y: number }, slow = false) => {
    let b: Ball = { ...start, vx: 0, vy: 0 };
    let far = 0;
    for (let i = 0; i < n; i++) {
      b = stepBall(c, b, d, 1 / 240, slow).ball;
      far = Math.max(far, Math.hypot(b.vx, b.vy));
    }
    return far;
  };
  assert.ok(run(side, 60, { x: -t.y, y: t.x }) <= SURFACES.grass.cap + 1e-9, "草むらはおそい");
  assert.ok(run(p, 60, t) > SURFACES.grass.cap * 2, "道は速い");
  // うんち・かみなりのあいだは、道でもおそい
  assert.ok(run(p, 240, t, true) <= SURFACES.road.cap * SLOW_FACTOR + 1e-9);
  // 草むらに速いまま入ると、すぐにおそくなる
  let b: Ball = { ...side, vx: 0.9, vy: 0 };
  for (let i = 0; i < 120; i++) b = stepBall(c, b, { x: 0, y: 0 }, 1 / 240).ball;
  assert.ok(Math.hypot(b.vx, b.vy) < 0.2);
  // 傾きの角度：右が下がると x が正、手前が下がると y が正。25度でいっぱい
  assert.deepEqual(tiltFromAngles(50, -12.5), { x: -0.5, y: 1 });
});

test("森：草むらの外には入れず、はね返る", () => {
  for (const id of COURSE_IDS) {
    const c = { ...makeCourse(id), boosts: [], bumpers: [] };
    for (const dir of [
      { x: 0.3, y: -1 },
      { x: -1, y: 0.2 },
      { x: 1, y: 1 },
    ]) {
      let b: Ball = { ...c.start, vx: 0, vy: 0 };
      let worst = -1;
      for (let i = 0; i < 240 * 10; i++) {
        b = stepBall(c, b, dir, 1 / 240).ball;
        worst = Math.max(worst, roadNear(c, b).edge);
      }
      assert.ok(worst <= GRASS_BAND + 1e-6, `${id} 森に入った ${worst}`);
    }
  }
});

test("ギミックとアイテムの箱は道の上。スタート・ゴールの線のそばにはない", () => {
  for (const spec of COURSES) {
    const c = makeCourse(spec.id);
    assert.equal(c.boosts.length, spec.boosts?.length ?? 0, spec.id);
    assert.equal(c.bumpers.length, spec.bumpers?.length ?? 0, spec.id);
    assert.equal(c.ice.length, spec.ice?.length ?? 0, spec.id);
    assert.equal(c.itemBoxes.length, spec.items.length * 2, spec.id);
    const n = c.path.length - 1;
    for (const o of [...c.boosts, ...c.bumpers, ...c.itemBoxes]) {
      assert.ok(onRoad(c, o), spec.id);
      const i = roadNear(c, o).index;
      assert.ok(i >= 20 && i <= n - 20, `${spec.id} 線のそば`);
    }
    for (const z of c.ice) assert.ok(z.from >= 20 && z.to <= n - 20 && z.from < z.to, `${spec.id} 氷`);
  }
  let c = makeCourse("meadow");
  // ダッシュ板に乗ると、矢印の向きに速くなる
  const o = c.boosts[0];
  const r = stepBall(c, { x: o.x, y: o.y, vx: 0, vy: 0 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(r.event, "boost");
  assert.ok(r.ball.vx * o.dx + r.ball.vy * o.dy >= BOOST_SPEED * 0.99);
  // くいに向かうと、はね返る
  c = makeCourse("forest");
  const k = c.bumpers[0];
  const t = along(c, roadNear(c, k).index);
  const hit = stepBall(c, { x: k.x - t.x * 0.05, y: k.y - t.y * 0.05, vx: t.x * 0.8, vy: t.y * 0.8 }, { x: 0, y: 0 }, 1 / 240);
  assert.equal(hit.event, "bump");
  assert.ok(hit.ball.vx * t.x + hit.ball.vy * t.y < 0);
  // 氷の上は止まりにくい
  c = makeCourse("lake");
  const z = c.ice[0];
  const zi = Math.floor((z.from + z.to) / 2);
  assert.equal(surfaceAt(c, c.path[zi]), "ice");
  // 氷の上は、横に傾けてもほとんど曲がれず、止まらない（道とくらべる）
  const turn = (at: Point) => {
    const tt = along(c, roadNear(c, at).index);
    let b: Ball = { ...at, vx: tt.x * 0.6, vy: tt.y * 0.6 };
    for (let k = 0; k < 60; k++) b = stepBall(c, b, { x: -tt.y, y: tt.x }, 1 / 240).ball;
    return { side: Math.abs(b.vx * -tt.y + b.vy * tt.x), fwd: b.vx * tt.x + b.vy * tt.y };
  };
  const onIce = turn(c.path[zi]);
  const plain = Array.from({ length: c.path.length - 1 }, (_, i) => i).find((i) => surfaceAt(c, c.path[i]) === "road" && !c.bumpers.some((o) => Math.hypot(o.x - c.path[i].x, o.y - c.path[i].y) < 0.15) && !c.boosts.some((o) => Math.hypot(o.x - c.path[i].x, o.y - c.path[i].y) < 0.15))!;
  const onRoadTurn = turn(c.path[plain]);
  assert.ok(onIce.side < onRoadTurn.side * 0.2, `氷で曲がれすぎ ${onIce.side} ${onRoadTurn.side}`);
  assert.ok(onIce.fwd > 0.59, `氷で止まった ${onIce.fwd}`);
});

test("アイテム：ダッシュは進む向きに速く。うしろの人ほどかみなりが出やすい", () => {
  const c = makeCourse("meadow");
  // 止まっていても、道の進む向きにビューン
  const d = dash(c, { ...c.path[100], vx: 0, vy: 0 });
  const t = along(c, 100);
  assert.ok(d.vx * t.x + d.vy * t.y > BOOST_SPEED * 0.95);
  // 動いていれば、その向きに
  const d2 = dash(c, { ...c.path[100], vx: 0, vy: -0.3 });
  assert.ok(Math.abs(d2.vy + BOOST_SPEED) < 1e-9);
  // 1人ならかみなりは出ない
  for (let r = 0; r < 1; r += 0.01) assert.notEqual(rollItem(r, 0, 1), "thunder");
  const thunderRate = (rank: number) => {
    let k = 0;
    for (let r = 0; r < 1; r += 0.001) if (rollItem(r, rank, 4) === "thunder") k++;
    return k / 1000;
  };
  assert.ok(thunderRate(0) < thunderRate(1) && thunderRate(1) < thunderRate(3));
  assert.ok(thunderRate(0) > 0 && thunderRate(3) < 1);
});

test("うんちを落とす場所：ボールのすぐうしろ（進んでいる向きの反対）。森の中には置かない", () => {
  const need = (c: { ballR: number }) => c.ballR + MUD_R + MUD_GAP;
  for (const level of COURSE_IDS) {
    const c = makeCourse(level);
    const n = c.path.length - 1;
    for (let i = 0; i < n; i += 7) {
      const t = along(c, i);
      for (const off of [-c.width / 4, 0, c.width / 3]) {
        const at = { x: c.path[i].x - t.y * off, y: c.path[i].y + t.x * off };
        // 道の進む向きに走っているとき：その真うしろ
        const m = mudSpot(c, { ...at, vx: t.x * 0.4, vy: t.y * 0.4 });
        assert.ok(Math.abs(m.x - (at.x - t.x * need(c))) < 1e-3 && Math.abs(m.y - (at.y - t.y * need(c))) < 1e-3, `${level} ${i} ${off} 真うしろでない`);
        // 横に走っているときは、その反対がわ
        const s = mudSpot(c, { ...at, vx: -t.y * 0.4, vy: t.x * 0.4 });
        if (roadNear(c, s).edge < GRASS_BAND - 1e-3) {
          assert.ok(Math.abs(s.x - (at.x + t.y * need(c))) < 1e-3 && Math.abs(s.y - (at.y - t.x * need(c))) < 1e-3, `${level} ${i} ${off} 横うしろでない`);
        }
        // 止まっているときは、道の進む向きのうしろ
        const z = mudSpot(c, { ...at, vx: 0, vy: 0 });
        const d = Math.hypot(z.x - at.x, z.y - at.y);
        assert.ok(Math.abs(d - need(c)) < 1e-3, `${level} ${i} ${off} はなれ方 ${d}`);
        assert.ok((z.x - at.x) * t.x + (z.y - at.y) * t.y < 0, `${level} ${i} ${off} 前にある`);
      }
      // 森のきわで外へ向かって走っていても、うんちは森の中に入らない
      const edge = { x: c.path[i].x - t.y * (c.width / 2 + GRASS_BAND), y: c.path[i].y + t.x * (c.width / 2 + GRASS_BAND) };
      for (const v of [{ vx: t.y * 0.4, vy: -t.x * 0.4 }, { vx: -t.y * 0.4, vy: t.x * 0.4 }]) {
        const m = mudSpot(c, { ...edge, ...v });
        assert.ok(roadNear(c, m).edge <= GRASS_BAND + 1e-3, `${level} ${i} 森の中`);
      }
    }
  }
});

test("うんち：落とすと番号がつき、当たると消える。かみなりは使った人が記録される", () => {
  let s = createInitialState({ course: "meadow" }, 5, 2, ["はなこ", "たろう"]);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "ready" }, 1));
  s = ok(applyAction(s, { type: "mud", x: 0.4, y: 0.7 }, 0));
  s = ok(applyAction(s, { type: "mud", x: 0.5, y: 0.8 }, 1));
  assert.deepEqual(s.muds, [
    { id: 0, x: 0.4, y: 0.7, by: 0 },
    { id: 1, x: 0.5, y: 0.8, by: 1 },
  ]);
  s = ok(applyAction(s, { type: "hit", id: 0 }, 1));
  assert.deepEqual(
    s.muds.map((m) => m.id),
    [1],
  );
  // 同じうんちには2人は当たれない
  assert.equal(applyAction(s, { type: "hit", id: 0 }, 0).ok, false);
  // たくさん落としても、古いものから消える
  for (let i = 0; i < MAX_MUDS + 3; i++) s = ok(applyAction(s, { type: "mud", x: 0.5, y: 1 }, 0));
  assert.equal(s.muds.length, MAX_MUDS);
  assert.equal(s.nextMud, MAX_MUDS + 5);
  s = ok(applyAction(s, { type: "thunder" }, 1));
  assert.deepEqual(s.thunders, [1]);
});

test("記録：場所の知らせといっしょに送られ、結果にみんなの記録が出る", () => {
  let s = createInitialState({ course: "meadow" }, 5, 2, ["はなこ", "たろう"]);
  s = ok(applyAction(s, { type: "ready" }, 0));
  s = ok(applyAction(s, { type: "ready" }, 1));
  const st = { grass: 2345, bumps: 3, boosts: 2, items: 4, progress: 550.4 };
  s = ok(applyAction(s, { type: "pos", x: 0.5, y: 1, st }, 1));
  assert.deepEqual(s.stats[1], { ...st, progress: 550 });
  // おかしな記録は無視する（場所は受け付ける）
  s = ok(applyAction(s, { type: "pos", x: 0.5, y: 1, st: { grass: -1 } as never }, 1));
  assert.equal(s.stats[1]!.grass, 2345);
  s = ok(applyAction(s, { type: "goal", ms: 45000, st: { grass: 500, bumps: 0, boosts: 1, items: 2, progress: 1000 } }, 0));
  assert.deepEqual(getResult(s)!.details, [
    "はなこ：45.0秒でゴール／草むら0.5秒／くい0回／ダッシュ板1回／アイテム2回",
    "たろう：2周め（レースの55%）／草むら2.3秒／くい3回／ダッシュ板2回／アイテム4回",
  ]);
  assert.equal(cleanStats(null), null);
});

done();
