/** スマホならではの操作のゲーム（傾ける・何本もの指）の、課題の作り方と動きのテスト */
import { expect, test } from "vitest";
import { CUP_SHAPES, cupOf, FULL_ML, pourOf, rules as juice, stepFlow } from "../src/games/juice/rules";
import { heightOf, SHAPES } from "../src/games/juice/shapes";
import { cluesOf, DIAL, DIGITS, numberAt } from "../src/games/safe/rules";
import { FIELD as TW_FIELD, GAP, RADIUS, SPOTS, spotsOf } from "../src/games/twister/rules";

const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);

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
