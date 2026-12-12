/** スマホならではの操作のゲーム（傾ける・何本もの指）の、課題の作り方と動きのテスト */
import { expect, test } from "vitest";
import { angleOf, targetAt, taskOf, SWING } from "../src/games/angle/rules";
import { blocksAt, gustsOf, stepTower, windAt, TIME as CARRY_TIME, MAX_BLOCKS } from "../src/games/carry/rules";
import { FIELD as IR_FIELD, nearest, outOf, pathOf, speedOf } from "../src/games/iraira/rules";
import { walkOf, WALK_DEG, FULL_DEG } from "../src/games/daruma/rules";
import { CUPS, cupsOf, EMPTY, heightOf, OVERFLOW, overflowed, pourOf, scoreOf, stepPour } from "../src/games/juice/rules";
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

test("ジュースつぎ：1回に3杯。線は 40〜85％で、となりの杯とは 10％以上ちがう。浅い傾きでは出ず、深いほど勢いよく出る。あふれたら一番悪い点", () => {
  for (const seed of seeds) {
    for (const round of [0, 1, 2]) {
      const cups = cupsOf(seed, round);
      expect(cups).toEqual(cupsOf(seed, round));
      expect(cups).toHaveLength(CUPS);
      for (const [i, cup] of cups.entries()) {
        expect(cup.kind).toBe(round);
        expect(cup.juice).toBe(cups[0].juice);
        expect(cup.target).toBeGreaterThanOrEqual(40);
        expect(cup.target).toBeLessThanOrEqual(85);
        if (i > 0) expect(Math.abs(cup.target - cups[i - 1].target)).toBeGreaterThanOrEqual(10);
        expect(scoreOf(cup, { ...EMPTY, volume: 101 })).toBe(OVERFLOW);
        expect(scoreOf(cup, EMPTY)).toBe(OVERFLOW);
        expect(heightOf(cup, 0)).toBe(0);
        expect(heightOf(cup, 100)).toBeCloseTo(100, 6);
      }
    }
    const straight = cupsOf(seed, 0)[0];
    expect(scoreOf(straight, { ...EMPTY, volume: straight.target })).toBe(0);
  }
  expect(pourOf(0)).toBe(0);
  expect(pourOf(-30)).toBe(0);
  expect(pourOf(15)).toBeGreaterThan(0);
  expect(pourOf(15)).toBeLessThan(pourOf(25));
  expect(pourOf(60)).toBe(1);
});

test("ジュースつぎ：上が広いグラスは下の方が早くたまる。炭酸は勢いよく注ぐと泡が立ち、泡ごとあふれたら失敗", () => {
  const glass = { ...cupsOf(1, 1)[0], size: 1 };
  expect(heightOf(glass, 25)).toBeGreaterThan(25);
  expect(heightOf(glass, 75)).toBeGreaterThan(75);
  expect(heightOf(glass, 50) - heightOf(glass, 25)).toBeGreaterThan(heightOf(glass, 100) - heightOf(glass, 75));
  // 高さは量とともに増えていく
  for (let v = 1; v <= 100; v++) expect(heightOf(glass, v)).toBeGreaterThan(heightOf(glass, v - 1));

  const soda = { ...cupsOf(1, 2)[0], size: 1, target: 70 };
  const run = (gamma: number, until: number) => {
    let p = EMPTY;
    while (heightOf(soda, p.volume) < until && !overflowed(soda, p)) p = stepPour(soda, p, gamma, 1 / 60);
    return p;
  };
  const fast = run(40, 70);
  const slow = run(14, 70);
  expect(fast.foam).toBeGreaterThan(slow.foam);
  expect(fast.foam).toBeGreaterThan(15);
  // 泡がコップの口をこえたら、線の高さでもあふれ
  expect(scoreOf(soda, { flow: 0, volume: 80, foam: 25 })).toBe(OVERFLOW);
  expect(scoreOf(soda, { flow: 0, volume: 70, foam: 10 })).toBe(0);
  // まっすぐなコップには泡が立たない
  const plain = cupsOf(1, 0)[0];
  expect(stepPour(plain, EMPTY, 40, 0.5).foam).toBe(0);
});

test("ジュースつぎ：「できた！」（傾きを戻す）のあとも、出ているジュースは少し入る。勢いよく注いでいたほど多い", () => {
  const cup = { ...cupsOf(1, 0)[0], size: 1 };
  const after = (gamma: number) => {
    let p = EMPTY;
    for (let i = 0; i < 60; i++) p = stepPour(cup, p, gamma, 1 / 60);
    const at = p.volume;
    while (p.flow > 0) p = stepPour(cup, p, 0, 1 / 60);
    return p.volume - at;
  };
  expect(after(40)).toBeGreaterThan(8);
  expect(after(14)).toBeLessThan(after(40) / 3);
  // ゆっくり傾けても（1コマ目の流れが細くても）出はじめる
  let p = EMPTY;
  for (let i = 0; i < 30; i++) p = stepPour(cup, p, 10, 1 / 60);
  expect(p.flow).toBeGreaterThan(0);
  expect(p.volume).toBeGreaterThan(0);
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

test("イライラ道：道は遊ぶところに収まり、角の上ははみ出していない。浅い傾きでは動かない", () => {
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

test("指ツイスター：丸は重ならず、遊ぶところからはみ出さない", () => {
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

test("だるまさんがころんだ：少し前に傾けただけでは進まず、深く傾けるほど速い。後ろに傾けても進まない", () => {
  expect(walkOf(0)).toBe(0);
  expect(walkOf(WALK_DEG)).toBe(0);
  expect(walkOf(-30)).toBe(0);
  expect(walkOf(12)).toBeGreaterThan(0);
  expect(walkOf(12)).toBeLessThan(walkOf(18));
  expect(walkOf(FULL_DEG + 10)).toBe(1);
});
