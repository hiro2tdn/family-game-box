/** スマホならではの操作のゲーム（傾ける・何本もの指）の、課題の作り方と動きのテスト */
import { expect, test } from "vitest";
import { angleOf, targetAt, taskOf, SWING } from "../src/games/angle/rules";
import { blocksAt, gustsOf, stepTower, windAt, TIME as CARRY_TIME, MAX_BLOCKS } from "../src/games/carry/rules";
import { FIELD as IR_FIELD, nearest, outOf, pathOf, speedOf } from "../src/games/iraira/rules";
import { CUP_SHAPES, cupOf, FULL_ML, pourOf, rules as juice, stepFlow } from "../src/games/juice/rules";
import { heightOf, SHAPES } from "../src/games/juice/shapes";
import { cluesOf, DIAL, DIGITS, numberAt } from "../src/games/safe/rules";
import { FIELD as TW_FIELD, GAP, RADIUS, SPOTS, spotsOf } from "../src/games/twister/rules";

const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);

test("ぴったり角度：お題は 15〜75°（動くお題もこの中）。角度は 0〜90° に収める", () => {
  for (const seed of seeds) {
    for (const round of [0, 1, 2]) {
      const task = taskOf(seed, round);
      expect(task).toEqual(taskOf(seed, round));
      for (let t = 0; t < 10; t += 0.5) {
        expect(targetAt(task, t)).toBeGreaterThanOrEqual(15);
        expect(targetAt(task, t)).toBeLessThanOrEqual(75);
      }
      if (task.moving) expect(task.base - SWING).toBeGreaterThanOrEqual(15);
    }
  }
  expect(angleOf(-10)).toBe(0);
  expect(angleOf(120)).toBe(90);
});

test("ジュースつぎ：コップはふちを超えても少し耐える。あふれさせたら負けで、あふれさせずに一番多く入れた人の勝ち", () => {
  for (let seed = 1; seed < 40; seed++) {
    const c = cupOf(seed);
    expect(c.limit).toBeGreaterThan(FULL_ML);
    expect(c.limit).toBeLessThanOrEqual(FULL_ML + 15);
  }
  expect(pourOf(3)).toBe(0);
  expect(pourOf(18)).toBeLessThan(pourOf(28));
  const lim = cupOf(5).limit;
  let s = juice.createInitialState({}, 5, 3, ["", "", ""]);
  for (const [p, amount] of [[0, lim - 1], [1, lim + 0.5], [2, lim - 3]] as const) {
    const r = juice.applyAction(s, { type: "done", amount }, p);
    if (!r.ok) throw new Error(r.reason);
    s = r.state;
    expect(juice.applyAction(s, { type: "done", amount: 10 }, p).ok).toBe(false);
  }
  const res = juice.getResult(s);
  expect(res?.winner).toBe(0);
  expect(res?.details?.at(-1)).toContain("あふれた");
});

test("ジュースつぎ：「おしまい」のあとも流れは少し続き、細くなったら止まる", () => {
  let f = 1;
  let poured = 0;
  for (let i = 0; i < 100 && f > 0; i++) {
    f = stepFlow(f, 0, 1 / 60);
    poured += f / 60;
  }
  expect(f).toBe(0);
  expect(poured).toBeGreaterThan(0.05);
});

/** 0.25秒おくれて、かたむきと逆へ傾ける人 */
function carryRun(seed: number, k1: number, k2: number): number {
  let w = { x: 0, v: 0 };
  const dt = 1 / 60;
  const pushes: number[] = [];
  const gusts = gustsOf(seed);
  for (let t = 0; t < CARRY_TIME; t += dt) {
    pushes.push(Math.max(-1, Math.min(1, -(k1 * w.x + k2 * w.v))));
    const push = pushes.length > 15 ? pushes[pushes.length - 16] : 0;
    w = stepTower(w, push, windAt(gusts, t), blocksAt(t), dt);
    if (Math.abs(w.x) >= 1) return t;
  }
  return CARRY_TIME;
}

test("そーっと運ぶ：何もしないとすぐ倒れ、うまく直せば最後まで持つ。積み木は増えていく", () => {
  for (const seed of seeds.slice(0, 40)) {
    expect(gustsOf(seed)).toEqual(gustsOf(seed));
    expect(carryRun(seed, 0, 0)).toBeLessThan(10);
    expect(carryRun(seed, 1.5, 0.8)).toBe(CARRY_TIME);
  }
  expect(blocksAt(0)).toBeLessThan(blocksAt(CARRY_TIME - 0.1));
  expect(blocksAt(1000)).toBe(MAX_BLOCKS);
});

test("そーっと迷路：道は遊ぶところに収まり、角の上ははみ出していない。浅い傾きでは動かない", () => {
  for (const seed of seeds) {
    const path = pathOf(seed);
    expect(path).toEqual(pathOf(seed));
    for (const p of path) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(IR_FIELD.w);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(IR_FIELD.h);
      for (const round of [0, 1, 2]) expect(outOf(path, p, round)).toBe(false);
    }
    expect(nearest(path, path[path.length - 1]).left).toBeCloseTo(0);
  }
  expect(speedOf(1)).toBe(0);
  expect(speedOf(-40)).toBe(-1);
});

test("指からまり：丸は重ならず、遊ぶところからはみ出さない", () => {
  for (const seed of seeds) {
    const spots = spotsOf(seed);
    expect(spots).toHaveLength(SPOTS);
    expect(spots).toEqual(spotsOf(seed));
    spots.forEach((p, i) => {
      expect(p.x - RADIUS).toBeGreaterThanOrEqual(0);
      expect(p.x + RADIUS).toBeLessThanOrEqual(TW_FIELD.w);
      expect(p.y - RADIUS).toBeGreaterThanOrEqual(0);
      expect(p.y + RADIUS).toBeLessThanOrEqual(TW_FIELD.h);
      for (const q of spots.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(2 * RADIUS + 4);
    });
  }
  expect(GAP).toBeGreaterThan(2 * RADIUS);
});

test("金庫破り：計算の答えは 1〜39 で、書いてある計算と合う。となりは違う数", () => {
  const calc = (s: string) => Function(`return ${s.replace(/＋/g, "+").replace(/－/g, "-").replace(/×/g, "*")}`)() as number;
  for (const seed of seeds) {
    for (const round of [0, 1]) {
      const clues = cluesOf(seed, round);
      expect(clues).toHaveLength(DIGITS);
      clues.forEach((c, i) => {
        expect(calc(c.text)).toBe(c.answer);
        expect(c.answer).toBeGreaterThanOrEqual(1);
        expect(c.answer).toBeLessThan(DIAL);
        if (i > 0) expect(c.answer).not.toBe(clues[i - 1].answer);
      });
    }
  }
  expect(numberAt(0)).toBe(0);
  expect(numberAt(-9)).toBe(1);
  expect(numberAt(9)).toBe(DIAL - 1);
  expect(numberAt(-360 - 18)).toBe(2);
});


test("ジュースつぎ：どの形のコップも、量がふえると水面が上がり、ふちまでで高さ1", () => {
  for (let shape = 0; shape < CUP_SHAPES; shape++) {
    let prev = -1;
    for (let level = 0; level <= 100; level += 5) {
      const h = heightOf(shape, level);
      expect(h).toBeGreaterThanOrEqual(prev);
      prev = h;
    }
    expect(heightOf(shape, 100)).toBeCloseTo(1, 5);
    expect(heightOf(shape, 0)).toBe(0);
  }
  expect(SHAPES.length).toBe(CUP_SHAPES);
});
